"""Sift (Basalt 1.5.0) core for the browser.

Salinan ringan dari cassieorcasey/sift (paket `tkdl`): validasi URL TikTok (video,
foto, dan tautan pendek), parsing respons TikWM termasuk album foto, pemilihan varian
dan kandidat Source Fidelity / manual comparison tanpa watermark, seleksi foto parsial,
penamaan berkas, serta metadata pratinjau & deteksi duplikat. Jaringan (fetch TikWM +
unduh CDN + resume Range/ETag) dikerjakan JavaScript karena Pyodide tidak punya soket;
yang di sini hanya aturan murni, tanpa `requests`, SQLite, atau FFmpeg. Semua jawaban
berupa string JSON.
"""

import json
import re
import unicodedata
from urllib.parse import urljoin, urlsplit

HOSTS = ("tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com")
SHORT_HOSTS = ("vm.tiktok.com", "vt.tiktok.com")
BASE = "https://www.tikwm.com"
MAX_PHOTOS = 100


class SiftError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def normalize_indices(values, total):
    if not isinstance(values, (list, tuple)) or not values or len(values) > MAX_PHOTOS:
        raise SiftError("E_SELECTION", "Pilih minimal satu foto.")
    if any(type(i) is not int or i <= 0 for i in values):
        raise SiftError("E_SELECTION", "Nomor foto harus bilangan bulat positif.")
    indices = sorted(set(values))
    if indices[-1] > total:
        raise SiftError("E_SELECTION", f"Nomor foto di luar galeri ({total} foto).")
    return indices


def slug(text):
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9_-]+", "_", ascii_text).strip("_")[:60].rstrip("_")


def stem(meta, pattern):
    title = slug(meta["title"]) if pattern == "title" else ""
    if title and not re.fullmatch(r"CON|PRN|AUX|NUL|COM\d|LPT\d", title, re.I):
        return title
    return f"{slug(meta['author']) or 'video'}-{meta['id']}"


def canonical(value):
    """Kembalikan (url, post_id, media_type). Tautan pendek diteruskan ke TikWM (id & media_type None)."""
    value = (value or "").strip()
    url = value if "://" in value else "https://" + value
    try:
        parsed = urlsplit(url)
        host = parsed.hostname
        valid = parsed.scheme in ("https", "http") and parsed.netloc.lower() == host
    except ValueError:
        valid = False
    if not valid or host not in HOSTS:
        raise SiftError("E_INPUT", "Gunakan URL TikTok /@nama/video/ID, /@nama/photo/ID, atau tautan pendek TikTok.")
    path = parsed.path.rstrip("/")
    short = host in SHORT_HOSTS
    match = re.fullmatch(r"/@([\w.-]+)/(video|photo)/([0-9]{1,25})", path, re.ASCII)
    if match and not short:
        return "https://www.tiktok.com" + path, match[3], match[2]
    if re.fullmatch(r"/[A-Za-z0-9_-]+" if short else r"/t/[A-Za-z0-9_-]+", path):
        return "https://" + host + path, None, None
    raise SiftError("E_INPUT", "Gunakan URL TikTok /@nama/video/ID, /@nama/photo/ID, atau tautan pendek TikTok.")


def media_url(value):
    if not value:
        return None
    if isinstance(value, str):
        try:
            url = urljoin(BASE, value)
            parsed = urlsplit(url)
            if parsed.scheme == "https" and parsed.hostname and not parsed.username:
                return url
        except ValueError:
            pass
    raise SiftError("E_PROVIDER", "URL media tidak valid.")


def failure(message):
    msg = str(message)[:200]
    for code, terms in [
        ("E_PRIVATE", ("private", "deleted", "removed")),
        ("E_GEO", ("region", "country", "geo-block")),
        ("E_NOT_FOUND", ("not found", "does not exist", "couldn't find")),
        ("E_INPUT", ("invalid url", "invalid link", "parsing is failed")),
    ]:
        if any(t in msg.lower() for t in terms):
            return SiftError(code, msg)
    return SiftError("E_PROVIDER", msg or "Respons tidak dikenali.")


def parse_tikwm(payload):
    if not isinstance(payload, dict) or "code" not in payload:
        raise SiftError("E_PROVIDER", "JSON TikWM tidak dikenali.")
    if payload["code"] != 0:
        raise failure(payload.get("msg", ""))
    try:
        data = payload["data"]
        variants, photos = [], []
        images = data.get("images")
        if images is not None and not isinstance(images, list):
            raise ValueError()
        if images:
            for index, image in enumerate(images, 1):
                url = media_url(image)
                if not url:
                    raise ValueError()
                photos.append({"index": index, "url": url})
        else:
            for key, kind, size_key in (
                ("play", "mp4_nowm", "size"),
                ("hdplay", "mp4_hd", "hd_size"),
                ("wmplay", "mp4_wm", "wm_size"),
            ):
                url = media_url(data.get(key))
                if url and not (key == "hdplay" and variants and variants[0]["url"] == url):
                    size = data.get(size_key)
                    variants.append(
                        {
                            "kind": kind,
                            "url": url,
                            "size": size if isinstance(size, int) and size > 0 else None,
                        }
                    )
        video_id = str(data["id"])
        author = data["author"]["unique_id"]
        if (not variants and not photos) or not video_id.isdecimal() or not isinstance(author, str) or not author:
            raise ValueError()
        media_type = "photo" if photos else "video"
        duration_raw = data.get("duration")
        duration_s = int(duration_raw) if media_type == "video" and duration_raw is not None else None
        return {
            "id": video_id,
            "title": str(data.get("title") or ""),
            "author": author,
            "duration_s": duration_s,
            "cover_url": media_url(data.get("cover")),
            "variants": variants,
            "audio_url": media_url(data.get("music")),
            "media_type": media_type,
            "photos": photos,
        }
    except SiftError:
        raise
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError) as e:
        raise SiftError("E_PROVIDER", "Metadata TikWM tidak lengkap.") from e


def pick(meta, hd=False, watermark=False):
    choices = ["mp4_wm"] if watermark else (["mp4_hd", "mp4_nowm"] if hd else ["mp4_nowm", "mp4_hd"])
    return next((v for k in choices for v in meta["variants"] if v["kind"] == k), None)


def fidelity_candidates(meta):
    """Kembalikan kandidat MP4 tanpa watermark terurut untuk Source Fidelity (mp4_hd, mp4_nowm)."""
    order = ("mp4_hd", "mp4_nowm")
    by_kind = {v["kind"]: v for v in meta["variants"] if v["kind"] in order}
    return [by_kind[k] for k in order if k in by_kind]


def _default_media_control():
    return {
        "selection_mode": "auto",
        "frame_integrity": {"status": "not_run"},
        "av_sync": {"status": "not_run"},
        "transfer": {
            "resume_enabled": False,
            "resumed": False,
            "bytes_resumed": 0,
            "network_bytes": 0,
            "range_attempts": 0,
            "restart_count": 0,
        },
    }


def plan(url, payload, fmt, quality, naming, with_audio=False):
    if fmt not in ("auto", "mp4", "mp3", "photo"):
        raise SiftError("E_INPUT", "Format tidak dikenali.")
    if quality not in ("nowm", "hd", "wm", "source"):
        raise SiftError("E_INPUT", "Kualitas tidak dikenali.")
    meta = parse_tikwm(payload)
    audio_available = bool(meta["audio_url"])
    formats_available = (
        ["mp4", "mp3"]
        if meta["media_type"] == "video"
        else (["photo", "mp3"] if audio_available else ["photo"])
    )
    photo_count = len(meta["photos"])
    target = ("photo" if meta["media_type"] == "photo" else "mp4") if fmt == "auto" else fmt

    if target == "mp3":
        direct = meta["audio_url"]
        if not direct:
            raise SiftError("E_NO_AUDIO", "TikWM tidak menyediakan audio untuk postingan ini.")
        return {
            "canonical_url": url,
            "video_id": meta["id"],
            "provider": "tikwm",
            "media_type": meta["media_type"],
            "title": meta["title"],
            "author": meta["author"],
            "duration_s": meta["duration_s"],
            "cover_url": meta["cover_url"],
            "variant": "audio",
            "format": "mp3",
            "filename": f"{stem(meta, naming)}.mp3",
            "media_url": direct,
            "size": None,
            "photos": [],
            "audio_url": direct,
            "with_audio": False,
            "formats_available": formats_available,
            "audio_available": audio_available,
            "photo_count": photo_count,
            "quality_requested": quality,
            "quality_status": "standard",
            "integrity_status": "pending",
            "fidelity_scan_status": "pending",
            "original_status": "not_checked",
            "candidates": [],
            **_default_media_control(),
        }

    if target == "photo":
        if meta["media_type"] != "photo":
            raise SiftError("E_FORMAT", "Postingan ini adalah video, bukan album foto.")
        if photo_count > MAX_PHOTOS:
            raise SiftError("E_IO", "Jumlah foto melebihi batas.")
        want_audio = bool(with_audio)
        if want_audio and not meta["audio_url"]:
            raise SiftError("E_NO_AUDIO", "Soundtrack album tidak tersedia.")
        return {
            "canonical_url": url,
            "video_id": meta["id"],
            "provider": "tikwm",
            "media_type": "photo",
            "title": meta["title"],
            "author": meta["author"],
            "duration_s": None,
            "cover_url": meta["cover_url"] or meta["photos"][0]["url"],
            "variant": "photo_album",
            "format": "photo",
            "filename": f"{stem(meta, naming)}.zip",
            "media_url": meta["photos"][0]["url"],
            "size": None,
            "photos": meta["photos"],
            "audio_url": meta["audio_url"] if want_audio else None,
            "with_audio": want_audio,
            "formats_available": formats_available,
            "audio_available": audio_available,
            "photo_count": photo_count,
            "photo_total": photo_count,
            "selected_photos": [p["index"] for p in meta["photos"]],
            "quality_requested": quality,
            "quality_status": "standard",
            "integrity_status": "pending",
            "fidelity_scan_status": "pending",
            "original_status": "not_checked",
            "candidates": [],
            **_default_media_control(),
        }

    if meta["media_type"] == "photo":
        raise SiftError("E_FORMAT", "Postingan ini adalah album foto. Pilih Auto atau Foto.")
    if quality == "source":
        candidates = fidelity_candidates(meta)
        if not candidates:
            raise SiftError("E_QUALITY", "TikWM tidak menyediakan kandidat MP4 tanpa watermark.")
        variant = candidates[0]
        quality_status = "pending"
    else:
        variant = pick(meta, hd=quality == "hd", watermark=quality == "wm")
        if not variant:
            raise SiftError("E_PROVIDER", "TikWM tidak memiliki varian ini. Coba pilihan lain.")
        candidates = [variant]
        quality_status = "pending" if quality == "hd" else "standard"
    return {
        "canonical_url": url,
        "video_id": meta["id"],
        "provider": "tikwm",
        "media_type": "video",
        "title": meta["title"],
        "author": meta["author"],
        "duration_s": meta["duration_s"],
        "cover_url": meta["cover_url"],
        "variant": variant["kind"],
        "format": "mp4",
        "filename": f"{stem(meta, naming)}.mp4",
        "media_url": variant["url"],
        "size": variant["size"],
        "photos": [],
        "audio_url": None,
        "with_audio": False,
        "formats_available": formats_available,
        "audio_available": audio_available,
        "photo_count": 0,
        "quality_requested": quality,
        "quality_status": quality_status,
        "integrity_status": "pending",
        "fidelity_scan_status": "pending",
        "original_status": "not_checked",
        "candidates": candidates,
        **_default_media_control(),
    }


def _reply(fn):
    try:
        return json.dumps({"ok": True, "value": fn()})
    except SiftError as e:
        return json.dumps({"ok": False, "code": e.code, "message": str(e)})
    except Exception as e:  # jaring pengaman terakhir
        return json.dumps({"ok": False, "code": "E_PROVIDER", "message": str(e) or type(e).__name__})


def canonical_json(value):
    def run():
        url, video_id, media_type = canonical(value)
        return {"url": url, "video_id": video_id, "media_type": media_type}

    return _reply(run)


def plan_json(url, payload_text, fmt, quality, naming, with_audio=False):
    def run():
        try:
            payload = json.loads(payload_text)
        except ValueError as e:
            raise SiftError("E_PROVIDER", "JSON TikWM tidak valid.") from e
        return plan(url, payload, fmt, quality, naming, with_audio=with_audio)

    return _reply(run)


def comparison_json(url, payload_text, naming="id"):
    def run():
        try:
            payload = json.loads(payload_text)
        except ValueError as e:
            raise SiftError("E_PROVIDER", "JSON TikWM tidak valid.") from e
        result = plan(url, payload, "mp4", "source", naming, with_audio=False)
        result["operation"] = "compare"
        result["selection_mode"] = "manual"
        return result

    return _reply(run)
