use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::Write,
    path::PathBuf,
    sync::Mutex,
};

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Data {
    pub preferences: Value,
    #[serde(default)]
    pub quotas: HashMap<String, Value>,
    #[serde(default)]
    pub alerts: HashSet<String>,
    #[serde(default)]
    pub position: Option<(i32, i32)>,
}
pub struct Store {
    pub path: PathBuf,
    pub data: Mutex<Data>,
}
impl Store {
    pub fn open(path: PathBuf) -> Result<Self, String> {
        let data = match fs::read(&path) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| {
                "Saved state is unreadable. Back up state.json before resetting it.".to_string()
            })?,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Data {
                preferences: json!({}),
                ..Data::default()
            },
            Err(e) => return Err(e.to_string()),
        };
        Ok(Self {
            path,
            data: Mutex::new(data),
        })
    }
    pub fn read(&self) -> Result<Data, String> {
        self.data
            .lock()
            .map(|d| d.clone())
            .map_err(|_| "State is busy".into())
    }
    pub fn update<T>(&self, operation: impl FnOnce(&mut Data) -> T) -> Result<T, String> {
        let mut guard = self.data.lock().map_err(|_| "State is busy".to_string())?;
        let mut candidate = guard.clone();
        let result = operation(&mut candidate);
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let temporary = self.path.with_extension("tmp");
        let bytes = serde_json::to_vec_pretty(&candidate).map_err(|e| e.to_string())?;
        let mut file = fs::File::create(&temporary).map_err(|e| e.to_string())?;
        file.write_all(&bytes)
            .and_then(|_| file.sync_all())
            .map_err(|e| e.to_string())?;
        fs::rename(&temporary, &self.path).map_err(|e| e.to_string())?;
        *guard = candidate;
        Ok(result)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn persists_and_deduplicates_across_restart() {
        let path = std::env::temp_dir().join(format!("quota-{}.json", uuid::Uuid::new_v4()));
        let s = Store::open(path.clone()).unwrap();
        assert!(s.update(|d| d.alerts.insert("low:cycle".into())).unwrap());
        assert!(!s.update(|d| d.alerts.insert("low:cycle".into())).unwrap());
        let reopened = Store::open(path.clone()).unwrap();
        assert!(reopened.read().unwrap().alerts.contains("low:cycle"));
        fs::remove_file(path).unwrap();
    }
}
