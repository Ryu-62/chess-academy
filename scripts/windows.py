"""Build from the official Windows Electron archive and an existing production dist."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ELECTRON_SHA = "e7677a96d51a3c6f4eb6b3d9fc68600f50720e31b9d9ce2f5afab1bbe091348d"

def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def stage_app(target):
    target.mkdir(parents=True)
    for name in ("main.cjs", "package.json", "updates.cjs", "update.pub"):
        shutil.copyfile(ROOT / "desktop" / name, target / name)

    # Git ignores do not control what a local build can copy into an installer.
    allowed = {
        "index.html", "chess-icon.png", "chess-study.jpg", "icon-192.png",
        "icon-512.png", "fonts/LICENSE.txt", "fonts/chess.ttf", "engine/COPYING.txt",
        "engine/stockfish-19-lite-single.js", "engine/stockfish-19-lite-single.wasm",
    }
    dist = ROOT / "dist"
    for source in dist.rglob("*"):
        name = source.relative_to(dist).as_posix()
        if source.is_symlink():
            raise ValueError(f"Unexpected symbolic link: {name}")
        if source.is_dir() or name in {"sw.js", "manifest.webmanifest"}:
            continue
        if name not in allowed and not re.fullmatch(r"assets/index-[\w-]+\.(js|css)", name):
            raise ValueError(f"Unexpected file in production build: {name}")
        destination = target / "dist" / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
    index = target / "dist/index.html"
    index.write_text(re.sub(r'<link rel="manifest"[^>]*>', '', index.read_text(encoding="utf-8")), encoding="utf-8")
    licenses = target / "dist/licenses"
    licenses.mkdir()
    shutil.copyfile(ROOT / "LICENSE", licenses / "ChessAcademy.txt")
    for folder, metadata in json.loads((ROOT / "package-lock.json").read_text())["packages"].items():
        if not folder or metadata.get("dev"):
            continue
        files = [p for p in (ROOT / folder).glob("*") if p.is_file() and p.name.lower().startswith(("license","licence","copying","notice"))]
        for p in files:
            shutil.copyfile(p, licenses / (folder.replace("/", "_") + "-" + p.name + ".txt"))
    (licenses / "stockfish.txt").write_text("Stockfish.js v19.0.1 (GPLv3)\nCorresponding source: stockfish-source.tar.gz alongside the installer.\nhttps://github.com/nmrugg/stockfish.js/tree/v19.0.1\n", encoding="utf-8")

def compact_payload(stage, tools, output):
    """Use the official Windows 7zr extractor with its matching source and notices."""
    extractor = tools / "7zr.exe"
    source = tools / "7z2606-src.7z"
    if digest(extractor) != "e80db2dad715a6c5adabe292d31ed54e11f4e9b99ca349827b50573b175891bc":
        raise SystemExit("7zr.exe checksum mismatch")
    if digest(source) != "e0364d39e8208557d939472c9a12d02ed1c12f45ca402e3b408bcaa63b36dd93":
        raise SystemExit("7-Zip source checksum mismatch")
    compressor = tools / ("7z.exe" if os.name == "nt" else "7zz")
    notices = stage / "7-Zip"
    subprocess.run([compressor, "e", source, "DOC/License.txt", "DOC/copying.txt",
                    f"-o{notices}"], check=True)
    shutil.copyfile(source, output / source.name)
    archive = stage.parent / "academy.7z"
    subprocess.run([compressor, "a", "-t7z", "-mx=9", "-m0=BCJ2",
                    "-m1=LZMA:d=96m:fb=128", "-m2=LZMA:d=32m", "-m3=LZMA:d=32m",
                    "-mb0:1", "-mb0s1:2", "-mb0s2:3", "-ms=on", archive, "."],
                   cwd=stage, check=True)
    return [f"-DPAYLOAD={archive}", f"-DEXTRACTOR={extractor}"]

def build(args):
    if digest(args.electron) != ELECTRON_SHA:
        raise SystemExit("Electron Windows x64 archive checksum mismatch")
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    version = json.loads((ROOT / "desktop/package.json").read_text())["version"]
    if not re.fullmatch(r"[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}", version):
        raise ValueError("Invalid release version")
    exe = out / "ChessAcademy-Setup-x64.exe"
    with tempfile.TemporaryDirectory() as temp:
        stage = Path(temp) / "windows"
        with zipfile.ZipFile(args.electron) as archive:
            archive.extractall(stage)
        (stage / "electron.exe").rename(stage / "ChessAcademy.exe")
        (stage / "resources/default_app.asar").unlink(missing_ok=True)
        # Ship Japanese and Chromium's English fallback for this Japanese-only app.
        for locale in (stage / "locales").glob("*.pak"):
            if locale.name not in {"ja.pak", "en-US.pak"}:
                locale.unlink()
        stage_app(stage / "resources/app")
        options = compact_payload(stage, args.compact_tools.resolve(), out) if args.compact_tools else []
        remove = Path(temp) / "remove.nsh"
        lines = []
        for p in sorted(stage.rglob("*"), reverse=True):
            name = str(p.relative_to(stage)).replace("/", "\\")
            lines.append(('RMDir' if p.is_dir() else 'Delete')+' "$INSTDIR\\'+name+'"')
        remove.write_text("\n".join(lines), encoding="utf-8")
        subprocess.run([args.makensis, "-V2", f"-DVERSION={version}", *options, f"-DSTAGE={stage}", f"-DREMOVE_LIST={remove}", f"-DOUTPUT={exe}", str(ROOT / "desktop/installer.nsi")], check=True)
    (out / "SHA256SUMS.txt").write_text(digest(exe)+"  "+exe.name+"\n",encoding="ascii")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--electron",type=Path,required=True)
    parser.add_argument("--makensis",default="makensis")
    parser.add_argument("--output",type=Path,default=ROOT / "release")
    parser.add_argument("--compact-tools", type=Path, help="7-Zip 26.06 tools and source directory")
    build(parser.parse_args())
