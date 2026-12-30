'use client';

import { useState, useRef, useEffect } from 'react';
import { API_BASE_URL, apiRequest } from '@/lib/api';

const WAVEFORM_HEIGHTS = [16, 28, 38, 22, 34, 44, 18, 32, 40, 26, 14, 14];

export default function RecordingCard({
  onTranscribeComplete,
  onDemoTrigger,
  loading,
  setLoading,
  patientId = 'PAT-84920',
  patientName = 'Mrs. Anita Sharma',
  draftTranscript = '',
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [sttMode, setSttMode] = useState('Ready');
  const [errorMsg, setErrorMsg] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerIntervalRef = useRef(null);
  const recognitionRef = useRef(null);
  const liveTranscriptRef = useRef('');

  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const formatTime = (secs) => {
    const mins = String(Math.floor(secs / 60)).padStart(2, '0');
    const remainderSecs = String(secs % 60).padStart(2, '0');
    return `${mins}:${remainderSecs}`;
  };

  const startLiveSpeechRecognition = () => {
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) {
      setSttMode('Recording (Backend STT)');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-IN';

      recognition.onresult = (event) => {
        let finalAdded = '';
        let currentInterim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalAdded += piece + ' ';
          } else {
            currentInterim += piece;
          }
        }
        if (finalAdded) {
          liveTranscriptRef.current = (liveTranscriptRef.current + ' ' + finalAdded).trim();
          setLiveTranscript(liveTranscriptRef.current);
        }
        setInterimText(currentInterim.trim());
      };

      recognition.onerror = (event) => {
        if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setSttMode(`Live mic notice: ${event.error}`);
        }
      };

      recognition.onend = () => {
        // Keep restarting while user is still recording
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          try {
            recognition.start();
          } catch {
            // ignore
          }
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setSttMode('Live Captions · en-IN');
    } catch {
      setSttMode('Recording (Backend STT)');
    }
  };

  const stopLiveSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setInterimText('');
  };

  const startRecording = async () => {
    setErrorMsg(null);
    liveTranscriptRef.current = '';
    setLiveTranscript('');
    setInterimText('');

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        throw new Error('Microphone API is not available in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
        mimeType = 'audio/ogg';
      }

      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = async () => {
        stopLiveSpeechRecognition();
        const actualMime = mediaRecorderRef.current?.mimeType || mimeType;
        const ext = actualMime.includes('mp4')
          ? 'm4a'
          : actualMime.includes('ogg')
          ? 'ogg'
          : actualMime.includes('wav')
          ? 'wav'
          : 'webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: actualMime });
        await handleUploadAudio(audioBlob, `consultation_recording.${ext}`);
      };

      mediaRecorderRef.current.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      startLiveSpeechRecognition();

      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      setErrorMsg(
        `Microphone unavailable: ${err.message || 'Permission denied'}. Allow mic access in browser settings or upload an audio file.`
      );
      setSttMode('Mic Blocked');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      setIsRecording(false);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
    }
  };

  const toggleRecording = () => {
    if (isRecording) stopRecording();
    else startRecording();
  };

  const analyzeTextTranscript = async (text) => {
    const clean = (text || '').trim();
    if (!clean) {
      setErrorMsg('No transcript text captured yet. Speak clearly into your mic or paste notes.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiRequest('/api/consultation/analyze', {
        method: 'POST',
        role: 'doctor',
        body: { transcript_text: clean, patient_id: patientId },
      });
      onTranscribeComplete(data);
      setSttMode('Draft Generated');
    } catch (err) {
      setErrorMsg(`Failed to analyze transcript: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadAudio = async (audioBlob, filename = 'consultation_recording.webm') => {
    setLoading(true);
    setErrorMsg(null);
    setSttMode('Transcribing audio...');

    const formData = new FormData();
    formData.append('file', audioBlob, filename);
    if (patientId) formData.append('patient_id', patientId);

    try {
      const response = await fetch(`${API_BASE_URL}/api/consultation/transcribe`, {
        method: 'POST',
        headers: { 'X-User-Role': 'doctor', 'X-User-Id': 'demo_doctor' },
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || `Backend STT error (${response.status})`);
      }

      const data = await response.json();
      setLiveTranscript(data.raw_transcript || liveTranscriptRef.current);
      onTranscribeComplete(data);
      setSttMode('Transcribed · Draft Ready');
    } catch (err) {
      // If browser Web Speech API captured real live text, analyze THAT instead of failing or faking demo data
      if (liveTranscriptRef.current.trim()) {
        setSttMode('Using Live Browser Transcript');
        await analyzeTextTranscript(liveTranscriptRef.current);
      } else {
        setErrorMsg(
          `${err.message}. Tip: Chrome/Edge live captions work with no API key, or add a free GROQ_API_KEY in backend/.env.`
        );
        setSttMode('Transcription Failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFileUploadChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    await handleUploadAudio(file, file.name);
  };

  const displayTranscript = (
    liveTranscript +
    (interimText ? ` ${interimText}` : '') ||
    draftTranscript ||
    ''
  ).trim();

  const transcriptLines = displayTranscript ? displayTranscript.split('\n').filter(Boolean) : [];

  return (
    <section className="space-y-4">
      {/* Dark Ink Hero Session Card */}
      <div className="bg-[#191B23] text-white rounded-[26px] p-5 shadow-[0_10px_28px_rgba(25,27,35,0.2)] space-y-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[12px] text-[#A0A4B8]">Active Patient Session</p>
            <div className="text-[34px] font-extrabold tracking-tight font-mono leading-tight mt-0.5">
              {formatTime(recordingSeconds)}
            </div>
          </div>
          <button
            onClick={toggleRecording}
            disabled={loading}
            aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
            className={`w-13 h-13 rounded-full flex items-center justify-center transition-all shadow-lg active:scale-95 ${
              isRecording
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : loading
                ? 'bg-[#32343D] cursor-not-allowed'
                : 'bg-[#2563EB] hover:bg-[#004AC6]'
            }`}
          >
            <span className="material-symbols-outlined text-[24px] text-white">
              {isRecording ? 'stop' : loading ? 'hourglass_empty' : 'mic'}
            </span>
          </button>
        </div>

        {/* Pill Waveform Bars */}
        <div className="flex items-center justify-between gap-1.5 h-12 px-0.5">
          {WAVEFORM_HEIGHTS.map((h, i) => (
            <div
              key={i}
              style={{ height: `${h}px` }}
              className={`flex-1 rounded-full transition-all waveform-pill ${
                !isRecording ? 'waveform-paused' : ''
              } ${i >= WAVEFORM_HEIGHTS.length - 2 ? 'bg-[#32343D]' : 'bg-[#2563EB]'}`}
            />
          ))}
        </div>

        <p className="text-[11px] text-[#A0A4B8] leading-snug">
          Audio is transcribed via live browser captions (free, no key) and/or free backend STT (Groq Whisper / SpeechRecognition).
        </p>

        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B4C5FF] hover:text-white cursor-pointer">
            <span className="material-symbols-outlined text-[15px]">upload_file</span>
            <span>Upload Audio File</span>
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={handleFileUploadChange}
              disabled={loading}
            />
          </label>
          <span className="text-[10px] font-mono text-[#A0A4B8]">{sttMode}</span>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs leading-snug">
          {errorMsg}
        </div>
      )}

      {/* Live Transcript Card */}
      <div className="card-elevated p-5 space-y-3">
        <div className="flex items-center justify-between pb-2.5 divider-dashed">
          <h3 className="text-[15px] font-bold text-[#191B23]">Live Transcript</h3>
          <span className="text-[11px] font-mono text-[#5C5E68]">
            {isRecording ? 'Listening...' : 'en-IN · STT'}
          </span>
        </div>

        <div className="space-y-3 text-[13px] leading-relaxed min-h-[72px]">
          {transcriptLines.length === 0 ? (
            <p className="text-[12px] text-[#5C5E68] py-2">
              Tap the microphone button above to record a live consultation for <strong>{patientName}</strong>.
              Words appear here live in Chrome/Edge while you speak, or upload an audio file.
            </p>
          ) : (
            transcriptLines.map((line, idx) => {
              const colonIdx = line.indexOf(':');
              const speaker = colonIdx > 0 ? line.slice(0, colonIdx).trim() : null;
              const body = colonIdx > 0 ? line.slice(colonIdx + 1).trim() : line;
              const isDoc = speaker && /dr\.|doctor/i.test(speaker);
              return (
                <div key={idx}>
                  {speaker && (
                    <p className={`text-[12px] font-bold ${isDoc ? 'text-[#004AC6]' : 'text-[#5C5E68]'}`}>
                      {speaker}
                    </p>
                  )}
                  <p className="text-[#191B23]">{body}</p>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            onClick={onDemoTrigger}
            disabled={loading}
            className="text-[11px] font-semibold text-[#5C5E68] hover:text-[#191B23]"
          >
            Test Sample Note
          </button>
          <button
            onClick={() =>
              displayTranscript ? analyzeTextTranscript(displayTranscript) : onDemoTrigger?.()
            }
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#004AC6] disabled:opacity-50 text-white text-[12px] font-semibold shadow-[0_6px_16px_rgba(37,99,235,0.28)] transition-all"
          >
            <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
            <span>{loading ? 'Generating...' : 'Generate Draft'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
