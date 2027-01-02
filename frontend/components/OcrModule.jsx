'use client';

import { useEffect, useState } from 'react';
import { CloudUpload, Pencil, ChevronDown, ChevronUp } from 'lucide-react';
import { API_BASE_URL, apiRequest, getAuthHeaders } from '@/lib/api';

export default function OcrModule({ patientId, patientName, role = 'doctor' }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [manualText, setManualText] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [savedReport, setSavedReport] = useState(null);
  const [patientReports, setPatientReports] = useState([]);
  const [error, setError] = useState(null);
  const [editingIdx, setEditingIdx] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [showRawOcr, setShowRawOcr] = useState(false);

  useEffect(() => {
    setFile(null);
    setPreviewUrl(null);
    setManualText('');
    setSavedReport(null);
    setPatientReports([]);
    setError(null);
    setEditingIdx(null);
    setEditValue('');

    if (!patientId) return;
    let active = true;
    const loadReports = async () => {
      try {
        const res = await apiRequest(`/api/reports/${encodeURIComponent(patientId)}`, { role });
        if (active) {
          const list = (res.reports || []).filter((r) => !r.patient_id || r.patient_id === patientId);
          setPatientReports(list);
          if (list.length > 0) {
            const first = list[0];
            setSavedReport({
              ...first,
              metrics: first.structured_data?.metrics || [],
              findings: first.structured_data?.findings || [],
            });
          }
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    };
    loadReports();
    return () => {
      active = false;
    };
  }, [patientId, role]);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setPreviewUrl(selectedFile.type.startsWith('image/') ? URL.createObjectURL(selectedFile) : null);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file || !patientId) return;
    setLoading(true);
    setError(null);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('patient_id', patientId);
    formData.append('report_date', reportDate);

    try {
      const response = await fetch(`${API_BASE_URL}/api/reports/upload`, {
        method: 'POST',
        headers: getAuthHeaders(role),
        body: formData,
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || 'Report upload failed. You can also paste OCR text below.');
      }
      const data = await response.json();
      setSavedReport(data.report);
    } catch (err) {
      setError(err.message);
      setShowPaste(true);
    } finally {
      setLoading(false);
    }
  };

  const handleProcessTextReport = async () => {
    if (!manualText.trim() || !patientId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest('/api/reports/process-text', {
        method: 'POST',
        role,
        body: {
          patient_id: patientId,
          filename: file?.name || `Lab_Report_${reportDate}.txt`,
          raw_text: manualText.trim(),
          report_date: reportDate,
        },
      });
      setSavedReport(data.report);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCorrection = async (metricIdx) => {
    if (!savedReport || role !== 'doctor') return;
    const numeric = Number(editValue);
    if (Number.isNaN(numeric)) return;

    const updatedMetrics = savedReport.metrics.map((m, i) =>
      i === metricIdx
        ? { metric_id: m.id, original_name: m.original_name, value: numeric, unit: m.unit }
        : { metric_id: m.id, original_name: m.original_name, value: m.value, unit: m.unit }
    );

    try {
      const res = await apiRequest(`/api/reports/${savedReport.id}/metrics`, {
        method: 'PATCH',
        role,
        body: { metrics: updatedMetrics },
      });
      setSavedReport({
        ...savedReport,
        metrics: res.metrics,
        clinical_summary: res.clinical_summary,
        patient_summary: res.patient_summary,
      });
      setEditingIdx(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const displayReport = savedReport;

  return (
    <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
      <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-28">
      {/* Dashed Upload Card (matches report_upload_ocr_mobile) */}
      <div className="bg-white rounded-[26px] border-2 border-dashed border-[#D3D6E4] p-7 text-center space-y-3">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#E8F1FF] text-[#004AC6] flex items-center justify-center">
          <CloudUpload className="w-7 h-7" />
        </div>

        <div>
          <h3 className="text-[16px] font-bold text-[#191B23]">Attach Lab PDF or Photo</h3>
          <p className="text-[12px] text-[#5C5E68] mt-1">
            Bound to {patientName} ({patientId}) · {role === 'patient' ? 'patient-uploaded' : 'doctor'}
          </p>
        </div>

        {previewUrl && (
          <img src={previewUrl} alt="Preview" className="max-h-36 mx-auto rounded-xl object-contain" />
        )}

        <input
          type="file"
          accept="image/*,application/pdf,text/plain"
          onChange={handleFileChange}
          className="hidden"
          id="ocr-upload-file"
        />

        <div className="flex items-center justify-center gap-2 pt-1">
          <label
            htmlFor="ocr-upload-file"
            className="inline-block px-6 py-2.5 rounded-full bg-[#004AC6] hover:bg-[#2563EB] text-white text-[13px] font-semibold cursor-pointer shadow-[0_6px_16px_rgba(0,74,198,0.25)] transition-all"
          >
            {file ? 'Change File' : 'Choose File'}
          </label>
          {file && (
            <button
              onClick={handleUpload}
              disabled={loading}
              className="px-5 py-2.5 rounded-full bg-[#191B23] text-white text-[13px] font-semibold disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Extract'}
            </button>
          )}
        </div>

        <button
          onClick={() => setShowPaste(!showPaste)}
          className="text-[11px] font-semibold text-[#5C5E68] hover:text-[#004AC6]"
        >
          {showPaste ? 'Hide text parser' : 'Or paste lab report text directly'}
        </button>
      </div>

      {showPaste && (
        <div className="card-elevated p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#191B23]">Parse Lab Text</span>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="bg-[#F3F3FE] rounded-lg px-2 py-1 text-[11px]"
            />
          </div>
          <textarea
            rows={3}
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder={'Hb: 11.4 g/dL\nFBS: 92 mg/dL\nPlatelets: 245000 /uL'}
            className="w-full bg-[#F3F3FE] rounded-2xl p-3 text-xs font-mono text-[#191B23] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          />
          <button
            onClick={handleProcessTextReport}
            disabled={!manualText.trim() || loading}
            className="w-full py-2.5 rounded-full bg-[#2563EB] hover:bg-[#004AC6] disabled:opacity-50 text-white text-xs font-semibold"
          >
            Normalize &amp; Auto-Save Report
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-[#FFDAD6] text-[#93000A] text-xs">{error}</div>
      )}
      </div>

      {/* Live Saved Report Card */}
      <div className="lg:col-span-7">
      {displayReport ? (
        <div className="card-elevated p-5 space-y-3">
          <div className="flex items-start justify-between pb-3 divider-dashed">
            <div>
              <h3 className="text-[15px] font-bold text-[#191B23]">{displayReport.filename}</h3>
              <p className="text-[11px] text-[#5C5E68] mt-0.5">
                {displayReport.document_type} · {displayReport.report_date} · {displayReport.uploader_role}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#E6F7EE] text-[#0E5A36] text-[11px] font-semibold">
              Saved
            </span>
          </div>

          {displayReport.clinical_summary && (
            <p className="text-[12px] text-[#191B23] leading-relaxed bg-[#F5F6FA] rounded-2xl px-3.5 py-2.5">
              {displayReport.clinical_summary}
            </p>
          )}

          {/* Qualitative / Titre Findings (e.g. Widal, Serology, Positive/Negative) */}
          {((displayReport.findings || displayReport.structured_data?.findings || []).length > 0) && (
            <div className="space-y-2">
              {(displayReport.findings || displayReport.structured_data?.findings || []).map((f, idx) => {
                const isFlagged = ['positive', 'abnormal', 'high', 'low'].includes(
                  (f.status || '').toLowerCase()
                );
                return (
                  <div
                    key={idx}
                    className="bg-[#F3F3FE] rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#191B23] truncate">{f.test_name}</p>
                      {f.reference && (
                        <p className="text-[10px] text-[#5C5E68] truncate">Ref: {f.reference}</p>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        isFlagged
                          ? 'bg-[#FEF6D8] text-[#6E4B00]'
                          : 'bg-[#E6F7EE] text-[#0E5A36]'
                      }`}
                    >
                      {f.result}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2.5">
            {(displayReport.metrics || []).map((m, idx) => (
              <div
                key={m.id || idx}
                className="bg-[#F3F3FE] rounded-2xl px-4 py-3 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-[14px] font-bold text-[#191B23]">{m.normalized_name}</p>
                  <p className="text-[11px] font-mono text-[#5C5E68]">
                    OCR: {m.original_name} → {m.normalized_name}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {editingIdx === idx ? (
                    <>
                      <input
                        type="number"
                        step="any"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        className="w-16 bg-white rounded-lg px-2 py-1 text-xs border border-[#2563EB]"
                      />
                      <button
                        onClick={() => handleSaveCorrection(idx)}
                        className="px-2.5 py-1 bg-[#2563EB] text-white rounded-full text-[10px] font-bold"
                      >
                        Save
                      </button>
                    </>
                  ) : (
                    <>
                      <span
                        className={`text-[14px] font-extrabold font-mono ${
                          m.flag_status === 'low' || m.flag_status === 'high'
                            ? 'text-[#9A6B00]'
                            : 'text-[#191B23]'
                        }`}
                      >
                        {m.value} {m.unit}
                      </span>
                      {role === 'doctor' && (
                        <button
                          onClick={() => {
                            setEditingIdx(idx);
                            setEditValue(String(m.value));
                          }}
                          className="text-[#5C5E68] hover:text-[#004AC6]"
                          title="Edit extracted value"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {displayReport.raw_ocr_text && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRawOcr((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5C5E68] hover:text-[#191B23]"
              >
                {showRawOcr ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{showRawOcr ? 'Hide Raw OCR Text' : 'View Raw OCR Text'}</span>
              </button>
              {showRawOcr && (
                <pre className="mt-2 p-3 rounded-xl bg-[#F5F6FA] text-[11px] font-mono text-[#191B23] whitespace-pre-wrap max-h-48 overflow-y-auto">
                  {displayReport.raw_ocr_text}
                </pre>
              )}
            </div>
          )}

          {patientReports.length > 1 && (
            <div className="pt-2 border-t border-dashed border-[#E2E4EF] flex flex-wrap gap-1.5">
              {patientReports.map((r) => (
                <button
                  key={r.id}
                  onClick={() =>
                    setSavedReport({
                      ...r,
                      metrics: r.structured_data?.metrics || [],
                      findings: r.structured_data?.findings || [],
                    })
                  }
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                    displayReport.id === r.id
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F3F3FE] text-[#5C5E68]'
                  }`}
                >
                  {r.report_date} · {r.filename}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="card-elevated p-5 text-center text-xs text-[#5C5E68]">
          No saved medical reports for {patientId} yet. Upload a report or paste lab text.
        </div>
      )}
      </div>
    </div>
  );
}
