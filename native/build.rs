// The icon, the two hands and what Windows wants to know about the program.
use std::{env, path::Path};
fn main() {
    println!("cargo:rerun-if-env-changed=DCAT_VERSION"); println!("cargo:rerun-if-changed=../assets/icon.ico"); println!("cargo:rerun-if-changed=res"); println!("cargo:rerun-if-changed=build.rs");
    let v = env::var("DCAT_VERSION").ok().filter(|v| !v.is_empty()).unwrap_or(env::var("CARGO_PKG_VERSION").unwrap()); let n: Vec<u16> = v.split('.').map(|p| p.parse().unwrap_or(0)).chain([0; 4]).take(4).collect(); let q = format!("{},{},{},{}", n[0], n[1], n[2], n[3]);
    let here = env::var("CARGO_MANIFEST_DIR").unwrap(); let p = |f: &str| Path::new(&here).join(f).display().to_string().replace('\\', "/");
    let rc = format!(r#"1 ICON "{}"
10 CURSOR "{}"
11 CURSOR "{}"
1 24 "{}"
1 VERSIONINFO
FILEVERSION {q}
PRODUCTVERSION {q}
BEGIN
 BLOCK "StringFileInfo" BEGIN BLOCK "040904b0" BEGIN
  VALUE "CompanyName", "RaymonDev"
  VALUE "FileDescription", "Desktop Cat"
  VALUE "FileVersion", "{v}"
  VALUE "InternalName", "Desktop Cat"
  VALUE "LegalCopyright", "MIT License"
  VALUE "OriginalFilename", "Desktop Cat.exe"
  VALUE "ProductName", "Desktop Cat"
  VALUE "ProductVersion", "{v}"
 END END
 BLOCK "VarFileInfo" BEGIN VALUE "Translation", 0x409, 1200 END
END
"#, p("../assets/icon.ico"), p("res/grab.cur"), p("res/grabbing.cur"), p("res/app.manifest"));
    let f = Path::new(&env::var("OUT_DIR").unwrap()).join("app.rc"); std::fs::write(&f, rc).unwrap(); let _ = embed_resource::compile(&f, embed_resource::NONE);
}
