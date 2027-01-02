'use client';

import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2, FileUp, Sparkles, RotateCcw } from 'lucide-react';
import { API_BASE_URL, apiRequest, getAuthHeaders } from '@/lib/api';

const MINI_BARS = [8, 16, 12, 18, 10];

export default function RecordingCard({
  patientId,
  patientName,
  role = 'doctor',
  onTranscribeComplete,
  loading,
  setLoading,
  draftTranscript = '',
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcript, setTranscript] = useState(draftTranscript || '');
  const [interimText, setInterimText] = useState('');
  const [statusLabel, setStatusLabel] = useState('Ready');
  const [errorMsg, setErrorMsg] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerIntervalRef = useRef(null);
  const recognitionRef = useRef(null);
  const liveTranscriptRef = useRef('');
  const preRecordingTranscriptRef = useRef('');

  useEffect(() => {
    setTranscript(draftTranscript || '');
    setInterimText('');
    liveTranscriptRef.current = '';
    preRecordingTranscriptRef.current = '';
    setErrorMsg(null);
    setStatusLabel('Ready');
    setRecordingSeconds(0);
  }, [patientId, draftTranscript]);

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
      if (mediaRecorderRef.current?.stream) {
        mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  if (!patientId) {
    return (
      <div className="card-elevated p-4 text-center text-xs text-[#5C5E68]">
        Select a patient before starting a consultation recording.
      </div>
    );
  }

  const formatTime = (secs) => {
    const mins = String(Math.floor(secs / 60)).padStart(2, '0');
    const remainderSecs = String(secs % 60).padStart(2, '0');
    return `${mins}:${remainderSecs}`;
  };

  const startLiveSpeechRecognition = () => {
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) return;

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
          const prefix = preRecordingTranscriptRef.current.trim();
          setTranscript(
            prefix ? `${prefix}\n${liveTranscriptRef.current}` : liveTranscriptRef.current
          );
        }
        setInterimText(currentInterim.trim());
      };

      recognition.onerror = () => {
        // Backend Whisper STT will still transcribe the audio on stop
      };

      recognition.onend = () => {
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
    } catch {
      // ignore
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

  const transcribeAudioToEditableText = async (
    audioBlob,
    filename = 'consultation_recording.webm',
    { fromRecording = false } = {}
  ) => {
    setIsTranscribing(true);
    setErrorMsg(null);
    setStatusLabel('Transcribing...');

    const formData = new FormData();
    formData.append('file', audioBlob, filename);
    formData.append('patient_id', patientId);

    try {
      const response = await fetch(`${API_BASE_URL}/api/consultation/stt`, {
        method: 'POST',
        headers: getAuthHeaders(role),
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || `Transcription failed (${response.status})`);
      }

      const data = await response.json();
      const text = (data.raw_transcript || '').trim();
      if (text) {
        if (fromRecording) {
          // Always replace live browser captions from this recording with the authoritative Whisper text
          const prefix = preRecordingTranscriptRef.current.trim();
          setTranscript(prefix ? `${prefix}\n${text}` : text);
        } else {
          // Uploaded audio file: append to existing notes if present
          setTranscript((prev) => {
            const existing = prev.trim();
            return existing ? `${existing}\n${text}` : text;
          });
        }
        setStatusLabel('Review & Edit');
      }
    } catch (err) {
      if (fromRecording && liveTranscriptRef.current.trim()) {
        setStatusLabel('Review & Edit');
      } else {
        setErrorMsg(err.message || 'Audio transcription failed.');
        setStatusLabel('No Speech');
      }
    } finally {
      setIsTranscribing(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    preRecordingTranscriptRef.current = transcript.trim();
    liveTranscriptRef.current = '';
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

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopLiveSpeechRecognition();
        stream.getTracks().forEach((track) => track.stop());

        const actualMime = recorder.mimeType || mimeType;
        const ext = actualMime.includes('mp4')
          ? 'm4a'
          : actualMime.includes('ogg')
          ? 'ogg'
          : actualMime.includes('wav')
          ? 'wav'
          : 'webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: actualMime });
        if (audioBlob.size === 0) {
          setErrorMsg('No audio was captured. Check that your microphone is unmuted.');
          setStatusLabel('No Audio');
          return;
        }
        // Only transcribe to text — let clinician review & edit before generating draft
        await transcribeAudioToEditableText(audioBlob, `consultation_recording.${ext}`, {
          fromRecording: true,
        });
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      setStatusLabel('Recording');
      startLiveSpeechRecognition();

      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      setErrorMsg(
        `Microphone unavailable: ${err.message || 'Permission denied'}. Allow mic access or upload an audio file.`
      );
      setStatusLabel('Mic Blocked');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      setIsRecording(false);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      mediaRecorderRef.current.stop();
    }
  };

  const toggleRecording = () => {
    if (isRecording) stopRecording();
    else startRecording();
  };

  const handleFileUploadChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    await transcribeAudioToEditableText(file, file.name);
    e.target.value = '';
  };

  const handleGenerateDraft = async () => {
    const clean = transcript.trim();
    if (!clean) {
      setErrorMsg('Record audio, upload a file, or type clinical notes before generating a draft.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setStatusLabel('Analyzing...');
    try {
      const data = await apiRequest('/api/consultation/analyze', {
        method: 'POST',
        role,
        body: { transcript_text: clean, patient_id: patientId },
      });
      if (data.patient_id && data.patient_id !== patientId) {
        throw new Error('Backend returned a draft for a different patient.');
      }
      onTranscribeComplete?.(data);
      setStatusLabel('Draft Ready');
    } catch (err) {
      setErrorMsg(`Failed to generate draft: ${err.message}`);
      setStatusLabel('Review & Edit');
    } finally {
      setLoading(false);
    }
  };

  const busy = loading || isTranscribing;

  return (
    <section className="space-y-3">
      {/* Slim Single-Row Recorder Bar */}
      <div className="bg-[#191B23] text-white rounded-2xl px-4 py-3 shadow-[0_6px_18px_rgba(25,27,35,0.16)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={toggleRecording}
            disabled={busy}
            aria-label={isRecording ? 'Stop Recording' : 'Start Recording'}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-95 shrink-0 ${
              isRecording
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : busy
                ? 'bg-[#32343D] cursor-not-allowed'
                : 'bg-[#2563EB] hover:bg-[#004AC6]'
            }`}
          >
            {isRecording ? (
              <Square className="w-4 h-4 text-white fill-white" />
            ) : busy ? (
              <Loader2 className="w-4 h-4 text-white animate-spin" />
            ) : (
              <Mic className="w-5 h-5 text-white" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[16px] font-bold font-mono tracking-tight leading-none">
                {formatTime(recordingSeconds)}
              </span>
              {isRecording && (
                <div className="flex items-center gap-0.5 h-4">
                  {MINI_BARS.map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className="w-1 rounded-full bg-[#60A5FA] waveform-pill"
                    />
                  ))}
                </div>
              )}
            </div>
            <p className="text-[11px] text-[#A0A4B8] truncate mt-0.5">
              {statusLabel} · {patientName}
            </p>
          </div>
        </div>

        <label
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-[#E8F1FF] shrink-0 transition-colors ${
            busy || isRecording ? 'opacity-40 pointer-events-none' : 'cursor-pointer'
          }`}
        >
          <FileUp className="w-3.5 h-3.5" />
          <span>Audio</span>
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={handleFileUploadChange}
            disabled={busy || isRecording}
          />
        </label>
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs leading-snug">
          {errorMsg}
        </div>
      )}

      {/* Editable Transcript Review Card */}
      <div className="card-elevated p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-bold text-[#191B23]">Transcript</h3>
            <p className="text-[11px] text-[#5C5E68]">
              Review &amp; fix any typos or translations before generating the draft.
            </p>
          </div>
          {transcript.trim() && !isRecording && (
            <button
              type="button"
              onClick={() => {
                setTranscript('');
                liveTranscriptRef.current = '';
                setStatusLabel('Ready');
                setErrorMsg(null);
              }}
              disabled={busy}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5C5E68] hover:text-[#191B23] shrink-0"
              title="Clear transcript"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <textarea
          value={interimText ? `${transcript}${transcript ? ' ' : ''}${interimText}` : transcript}
          onChange={(e) => {
            setInterimText('');
            setTranscript(e.target.value);
          }}
          readOnly={isRecording || isTranscribing}
          rows={4}
          placeholder={
            isRecording
              ? 'Listening... speak clearly into your microphone.'
              : isTranscribing
              ? 'Transcribing audio...'
              : `Tap the mic to record for ${patientName} (${patientId}), upload audio, or type notes directly...`
          }
          className="w-full rounded-2xl bg-[#F5F6FA] border border-[#E2E4EF] px-3.5 py-2.5 text-[13px] text-[#191B23] placeholder:text-[#8E92A0] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:bg-white resize-y"
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-[#5C5E68]">
            {transcript.trim()
              ? `${transcript.trim().split(/\s+/).length} words`
              : 'Waiting for input'}
          </span>
          <button
            type="button"
            onClick={handleGenerateDraft}
            disabled={busy || isRecording || !transcript.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#004AC6] disabled:opacity-40 text-white text-[12px] font-semibold shadow-[0_4px_14px_rgba(37,99,235,0.28)] transition-all"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{loading ? 'Generating Draft...' : 'Generate Draft'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
