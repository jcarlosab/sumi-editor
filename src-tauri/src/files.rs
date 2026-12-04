use serde::Serialize;
use std::{
    collections::HashSet,
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
};

const IGNORED_DIRS: &[&str] = &[
    "node_modules",
    "dist",
    "release",
    "out",
    "build",
    "__pycache__",
    "target",
];
const MAX_TREE_DEPTH: usize = 12;

#[derive(Default)]
pub struct PathAccess {
    files: HashSet<PathBuf>,
    roots: HashSet<PathBuf>,
}

impl PathAccess {
    pub fn allow_file(&mut self, path: PathBuf) {
        self.files.insert(path);
    }

    pub fn allow_folder(&mut self, path: PathBuf) {
        self.roots.insert(path);
    }

    pub fn can_read(&self, path: &Path) -> bool {
        self.can_save(path) || self.roots.iter().any(|root| path.starts_with(root))
    }

    pub fn can_save(&self, path: &Path) -> bool {
        self.files.contains(path)
    }

    pub fn can_list(&self, path: &Path) -> bool {
        self.roots.contains(path)
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenFile {
    pub file_path: PathBuf,
    pub content: String,
}

#[derive(Serialize)]
pub struct TreeNode {
    pub name: String,
    pub path: PathBuf,
    #[serde(rename = "type")]
    pub kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<TreeNode>>,
}

pub fn read_text(path: &Path) -> io::Result<String> {
    if !path.is_file() {
        return Err(io::Error::other("Choose a regular file"));
    }
    let data = fs::read(path)?;
    if data.iter().take(8192).any(|&byte| byte == 0) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "File appears to be binary",
        ));
    }
    String::from_utf8(data)
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "File must be UTF-8"))
}

pub fn write_text(path: &Path, content: &str) -> io::Result<()> {
    let parent = path
        .parent()
        .ok_or_else(|| io::Error::other("Missing parent folder"))?;
    let permissions = match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.file_type().is_file() && !metadata.permissions().readonly() => {
            Some(metadata.permissions())
        }
        Ok(_) => {
            return Err(io::Error::new(
                io::ErrorKind::PermissionDenied,
                "Choose a writable regular file",
            ))
        }
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(error) => return Err(error),
    };
    let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
    temporary.write_all(content.as_bytes())?;
    if let Some(permissions) = permissions {
        temporary.as_file().set_permissions(permissions)?;
    }
    temporary.as_file().sync_all()?;
    temporary.persist(path).map_err(|failure| failure.error)?;
    Ok(())
}

pub fn read_tree(root: &Path) -> io::Result<TreeNode> {
    read_directory(root, 0)
}

fn read_directory(path: &Path, depth: usize) -> io::Result<TreeNode> {
    let mut directories = Vec::new();
    let mut files = Vec::new();
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        let child_path = entry.path();
        let kind = entry.file_type()?;
        if kind.is_dir() && depth < MAX_TREE_DEPTH && !IGNORED_DIRS.contains(&name.as_str()) {
            // Avoid following links or directory junctions outside the selected tree.
            if dunce::canonicalize(&child_path).is_ok_and(|resolved| resolved == child_path) {
                if let Ok(child) = read_directory(&child_path, depth + 1) {
                    directories.push(child);
                }
            }
        } else if kind.is_file() {
            files.push(TreeNode {
                name,
                path: child_path,
                kind: "file",
                children: None,
            });
        }
    }
    directories.sort_by_cached_key(|node| node.name.to_lowercase());
    files.sort_by_cached_key(|node| node.name.to_lowercase());
    directories.extend(files);
    Ok(TreeNode {
        name: path.file_name().map_or_else(
            || path.display().to_string(),
            |name| name.to_string_lossy().into_owned(),
        ),
        path: path.to_owned(),
        kind: "dir",
        children: Some(directories),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_utf8_and_replaces_existing_content() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("notas.md");
        write_text(&path, "Hola, mundo — 日本語").unwrap();
        assert_eq!(read_text(&path).unwrap(), "Hola, mundo — 日本語");
        write_text(&path, "versión dos").unwrap();
        assert_eq!(read_text(&path).unwrap(), "versión dos");
    }

    #[test]
    fn rejects_binary_and_invalid_utf8() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("resource.md");
        for bytes in [&b"not\0text"[..], &[0xff, 0xfe]] {
            fs::write(&path, bytes).unwrap();
            assert_eq!(
                read_text(&path).unwrap_err().kind(),
                io::ErrorKind::InvalidData
            );
        }
    }

    #[test]
    fn folder_grant_does_not_authorize_saving_unopened_files() {
        let root = PathBuf::from("chosen");
        let file = root.join("notes.md");
        let mut paths = PathAccess::default();
        paths.allow_folder(root.clone());
        assert!(paths.can_list(&root));
        assert!(paths.can_read(&file));
        assert!(!paths.can_read(&PathBuf::from("chosen-other").join("secret.md")));
        assert!(!paths.can_save(&file));
        paths.allow_file(file.clone());
        assert!(paths.can_save(&file));
    }

    #[test]
    fn tree_filters_hidden_and_generated_folders_and_sorts() {
        let folder = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(folder.path()).unwrap();
        for name in ["Notes", "node_modules", ".git"] {
            fs::create_dir(root.join(name)).unwrap();
        }
        for name in ["B.md", "a.md", ".hidden"] {
            fs::write(root.join(name), "").unwrap();
        }
        let tree = read_tree(&root).unwrap();
        let names = tree
            .children
            .unwrap()
            .into_iter()
            .map(|node| node.name)
            .collect::<Vec<_>>();
        assert_eq!(names, ["Notes", "a.md", "B.md"]);
    }
}
