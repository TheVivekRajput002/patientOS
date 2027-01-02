import os
import io
import wave
import time
import logging
import tempfile
import subprocess
from typing import Dict, Any, Tuple

# Optional imageio_ffmpeg import for static FFmpeg audio conversion
try:
    import imageio_ffmpeg
    HAS_FFMPEG = True
except ImportError:
    HAS_FFMPEG = False

from utils.env_loader import load_env

logger = logging.getLogger("patientOS.transcription")
logger.setLevel(logging.INFO)

# Optional SpeechRecognition import
try:
    import speech_recognition as sr
    HAS_SPEECH_RECOGNITION = True
except ImportError:
    HAS_SPEECH_RECOGNITION = False

# Optional Groq import
try:
    import groq
    HAS_GROQ = True
except ImportError:
    HAS_GROQ = False

# Optional OpenAI import
try:
    import openai
    HAS_OPENAI = True
except ImportError:
    HAS_OPENAI = False

# Optional Gemini import
try:
    import google.generativeai as genai
    HAS_GEMINI = True
except ImportError:
    HAS_GEMINI = False


class TranscriptionService:
    """
    Audio transcription service supporting multi-backend speech-to-text processing.
    Primary providers: Groq Whisper / OpenAI Whisper / Gemini 1.5 Flash / SpeechRecognition.
    Includes robust FFmpeg fallback conversion for WebM, MP3, M4A, AAC, and OGG formats.
    """

    def __init__(self):
        self._reload_api_keys()

    def _reload_api_keys(self):
        load_env()
        self.groq_api_key = os.getenv("GROQ_API_KEY")
        self.openai_api_key = os.getenv("OPENAI_API_KEY")
        self.gemini_api_key = os.getenv("GEMINI_API_KEY")

        if self.gemini_api_key and HAS_GEMINI:
            try:
                genai.configure(api_key=self.gemini_api_key)
            except Exception:
                pass

    def _convert_to_pcm_wav(self, audio_bytes: bytes) -> bytes:
        """
        Convert arbitrary audio input bytes (WebM, MP3, OGG, M4A, etc.) to 16kHz Mono 16-bit PCM WAV.
        """
        if not HAS_FFMPEG:
            return audio_bytes

        try:
            ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
            with tempfile.NamedTemporaryFile(suffix=".input", delete=False) as in_file:
                in_file.write(audio_bytes)
                in_path = in_file.name

            out_path = in_path + ".wav"
            try:
                cmd = [
                    ffmpeg_exe, "-y", "-i", in_path,
                    "-ar", "16000", "-ac", "1", "-f", "wav", out_path
                ]
                res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=15)
                if res.returncode == 0 and os.path.exists(out_path) and os.path.getsize(out_path) > 0:
                    with open(out_path, "rb") as f:
                        converted_bytes = f.read()
                    logger.info(f"Successfully converted audio to PCM WAV ({len(converted_bytes)} bytes)")
                    return converted_bytes
                else:
                    logger.warning(f"FFmpeg conversion exited with code {res.returncode}: {res.stderr.decode('utf-8', errors='ignore')}")
            finally:
                if os.path.exists(in_path):
                    os.remove(in_path)
                if os.path.exists(out_path):
                    os.remove(out_path)
        except Exception as err:
            logger.warning(f"Failed to convert audio via FFmpeg: {err}")

        return audio_bytes

    # Common Whisper hallucinations produced on silent or muted audio clips
    _SILENCE_HALLUCINATIONS = {
        "",
        ".",
        "..",
        "...",
        "you",
        "you.",
        "thank you",
        "thank you.",
        "thanks.",
        "thanks for watching",
        "thanks for watching.",
        "thank you for watching",
        "thank you for watching.",
        "bye",
        "bye.",
        "subtitle by",
        "subtitles by",
    }

    @classmethod
    def _is_meaningful_transcript(cls, text: str) -> bool:
        cleaned = " ".join((text or "").strip().lower().split())
        if not cleaned or cleaned in cls._SILENCE_HALLUCINATIONS:
            return False
        # Require at least one alphanumeric word of length >= 2
        alnum_chars = [c for c in cleaned if c.isalnum()]
        return len(alnum_chars) >= 2

    def _estimate_wav_duration(self, audio_bytes: bytes) -> float:
        """Estimate audio duration in seconds for WAV format."""
        try:
            with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
                frames = wf.getnframes()
                rate = wf.getframerate()
                if rate > 0:
                    return round(frames / float(rate), 2)
        except Exception:
            pass
        # Default rough estimate based on file size (assuming standard 16kHz mono)
        return round(max(1.0, len(audio_bytes) / 32000.0), 2)

    def transcribe(self, audio_bytes: bytes, filename: str = "audio.wav", mime_type: str = "audio/wav") -> Tuple[str, float]:
        """
        Transcribe audio bytes to text and return (transcript_text, duration_seconds).
        """
        self._reload_api_keys()
        start_time = time.time()
        wav_bytes = self._convert_to_pcm_wav(audio_bytes)
        duration_seconds = self._estimate_wav_duration(wav_bytes)

        # 1. Try Groq Whisper API if key present
        if self.groq_api_key and HAS_GROQ:
            try:
                client = groq.Groq(api_key=self.groq_api_key)
                ext = filename.split(".")[-1] if "." in filename else "wav"
                with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as tmp:
                    tmp.write(audio_bytes)
                    tmp_path = tmp.name

                try:
                    with open(tmp_path, "rb") as file_obj:
                        transcription = client.audio.transcriptions.create(
                            file=(filename, file_obj.read()),
                            model="whisper-large-v3-turbo",
                            response_format="text"
                        )
                    transcript_text = str(transcription).strip()
                    if self._is_meaningful_transcript(transcript_text):
                        logger.info(f"Successfully transcribed audio using Groq Whisper ({len(transcript_text)} chars)")
                        return transcript_text, duration_seconds
                    logger.warning(f"Groq Whisper returned silence/hallucination text ({transcript_text!r}); discarding.")
                finally:
                    if os.path.exists(tmp_path):
                        os.remove(tmp_path)
            except Exception as e:
                logger.warning(f"Groq Whisper transcription failed: {e}")

        # 2. Try OpenAI Whisper API if key present
        if self.openai_api_key and HAS_OPENAI:
            try:
                client = openai.OpenAI(api_key=self.openai_api_key)
                ext = filename.split(".")[-1] if "." in filename else "wav"
                with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as tmp:
                    tmp.write(audio_bytes)
                    tmp_path = tmp.name

                try:
                    with open(tmp_path, "rb") as file_obj:
                        transcription = client.audio.transcriptions.create(
                            model="whisper-1",
                            file=file_obj
                        )
                    transcript_text = transcription.text.strip()
                    if transcript_text:
                        logger.info(f"Successfully transcribed audio using OpenAI Whisper ({len(transcript_text)} chars)")
                        return transcript_text, duration_seconds
                finally:
                    if os.path.exists(tmp_path):
                        os.remove(tmp_path)
            except Exception as e:
                logger.warning(f"OpenAI Whisper transcription failed: {e}")

        # 3. Try Gemini API if key present
        if self.gemini_api_key and HAS_GEMINI:
            try:
                model = genai.GenerativeModel("gemini-1.5-flash")
                response = model.generate_content([
                    "Transcribe the following doctor-patient audio consultation verbatim.",
                    {"mime_type": mime_type, "data": audio_bytes}
                ])
                transcript_text = response.text.strip() if response.text else ""
                if transcript_text:
                    logger.info(f"Successfully transcribed audio using Gemini Audio ({len(transcript_text)} chars)")
                    return transcript_text, duration_seconds
            except Exception as e:
                logger.warning(f"Gemini Audio transcription failed: {e}")

        # 4. Try SpeechRecognition (Local Google STT engine) for PCM WAV audio
        if HAS_SPEECH_RECOGNITION:
            try:
                recognizer = sr.Recognizer()
                with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
                    tmp.write(wav_bytes)
                    tmp_path = tmp.name

                try:
                    with sr.AudioFile(tmp_path) as source:
                        audio_data = recognizer.record(source)
                        try:
                            text = recognizer.recognize_google(audio_data)
                            if text and text.strip():
                                logger.info(f"Successfully transcribed audio using SpeechRecognition Google engine ({len(text)} chars).")
                                return text.strip(), duration_seconds
                        except sr.UnknownValueError:
                            logger.warning("SpeechRecognition could not understand audio (unclear speech or silence).")
                        except sr.RequestError as req_err:
                            logger.warning(f"SpeechRecognition Google STT service request error: {req_err}")
                finally:
                    if os.path.exists(tmp_path):
                        os.remove(tmp_path)
            except Exception as e:
                logger.warning(f"SpeechRecognition processing fallback failed: {e}")

        # 5. Return empty string so API reports real error instead of fake hardcoded demo data
        logger.warning(
            "No STT provider could transcribe the audio. "
            "Configure a free GROQ_API_KEY (https://console.groq.com/keys) in backend/.env "
            "or ensure SpeechRecognition + imageio-ffmpeg can decode audible speech."
        )
        return "", duration_seconds


# Global singleton instance
transcription_service = TranscriptionService()

