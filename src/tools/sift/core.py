"""Sift (Basalt) core for the browser.

Salinan ringan dari cassieorcasey/sift (paket `tkdl`): validasi URL TikTok, parsing
respons TikWM, pemilihan varian, dan penamaan berkas. Jaringan (fetch TikWM + unduh CDN)
dikerjakan JavaScript karena Pyodide tidak punya soket; yang di sini hanya aturan murni,
tanpa `requests`, SQLite, atau FFmpeg. Semua jawaban berupa string JSON.
"""

import json
import re
import unicodedata
from urllib.parse import urljoin, urlsplit

HOSTS = ("tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com")
SHORT_HOSTS = ("vm.tiktok.com", "vt.tiktok.com")
BASE = "https://www.tikwm.com"


class SiftError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def slug(text):
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9_-]+", "_", ascii_text).strip("_")[:60].rstrip("_")


def stem(meta, pattern):
    title = slug(meta["title"]) if pattern == "title" else ""
    if title and not re.fullmatch(r"CON|PRN|AUX|NUL|COM\d|LPT\d", title, re.I):
        return title
    return f"{slug(meta['author']) or 'video'}-{meta['id']}"


def canonical(value):
    """Kembalikan (url, video_id). Tautan pendek diteruskan ke TikWM (id None)."""
    value = (value or "").strip()
    url = value if "://" in value else "https://" + value
    try:
        parsed = urlsplit(url)
        host = parsed.hostname
        valid = parsed.scheme in ("https", "http") and parsed.netloc.lower() == host
    except ValueError:
        valid = False
    if not valid or host not in HOSTS:
        raise SiftError("E_INPUT", "Gunakan URL TikTok /@nama/video/ID atau tautan pendek TikTok.")
    path = parsed.path.rstrip("/")
    short = host in SHORT_HOSTS
    match = re.fullmatch(r"/@([\w.-]+)/video/([0-9]{1,25})", path, re.ASCII)
    if match and not short:
        return "https://www.tiktok.com" + path, match[2]
    if re.fullmatch(r"/[A-Za-z0-9_-]+" if short else r"/t/[A-Za-z0-9_-]+", path):
        return "https://" + host + path, None
    raise SiftError("E_INPUT", "Gunakan URL TikTok /@nama/video/ID atau tautan pendek TikTok.")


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
        if data.get("images"):
            raise SiftError("E_SLIDESHOW", "Slideshow tidak didukung.")
        variants = []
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
        if not variants or not video_id.isdecimal() or not isinstance(author, str) or not author:
            raise ValueError()
        return {
            "id": video_id,
            "title": str(data.get("title") or ""),
            "author": author,
            "duration_s": int(data["duration"]),
            "cover_url": media_url(data.get("cover")),
            "variants": variants,
            "audio_url": media_url(data.get("music")),
        }
    except SiftError:
        raise
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError) as e:
        raise SiftError("E_PROVIDER", "Metadata TikWM tidak lengkap.") from e


def pick(meta, hd=False, watermark=False):
    choices = ["mp4_wm"] if watermark else (["mp4_hd", "mp4_nowm"] if hd else ["mp4_nowm", "mp4_hd"])
    return next((v for k in choices for v in meta["variants"] if v["kind"] == k), None)


def plan(url, payload, fmt, quality, naming):
    meta = parse_tikwm(payload)
    direct = meta["audio_url"] if fmt == "mp3" else None
    variant = pick(meta, hd=quality == "hd", watermark=quality == "wm")
    if fmt == "mp3" and not direct:
        raise SiftError("E_NO_AUDIO", "TikWM tidak menyediakan audio untuk video ini.")
    if fmt != "mp3" and not variant:
        raise SiftError("E_PROVIDER", "TikWM tidak memiliki varian ini. Coba pilihan lain.")
    return {
        "canonical_url": url,
        "video_id": meta["id"],
        "provider": "tikwm",
        "title": meta["title"],
        "author": meta["author"],
        "duration_s": meta["duration_s"],
        "cover_url": meta["cover_url"],
        "variant": "audio" if direct else variant["kind"],
        "format": fmt,
        "filename": f"{stem(meta, naming)}.{fmt}",
        "media_url": direct or variant["url"],
        "size": None if direct else variant["size"],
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
        url, video_id = canonical(value)
        return {"url": url, "video_id": video_id}

    return _reply(run)


def plan_json(url, payload_text, fmt, quality, naming):
    def run():
        try:
            payload = json.loads(payload_text)
        except ValueError as e:
            raise SiftError("E_PROVIDER", "JSON TikWM tidak valid.") from e
        return plan(url, payload, fmt, quality, naming)

    return _reply(run)
