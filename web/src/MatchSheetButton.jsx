import React, { useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { downloadFile } from './api';

/** Downloads the printable TAMAULA match sheet (PDF) for one match. */
export default function MatchSheetButton({ matchId, label = 'Match sheet', className = 'rc-btn', style }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function download(event) {
    event.stopPropagation();
    setBusy(true);
    setError('');

    try {
      await downloadFile(`/documents/match-sheet/${matchId}`, 'TAMAULA-Match-Sheet.pdf');
    } catch (e) {
      setError(e.message || 'Could not create the match sheet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <button type="button" className={className} style={style} onClick={download} disabled={busy}>
        {busy ? <Loader2 size={14} className="rc-spin" /> : <FileText size={14} />} {busy ? 'Preparing...' : label}
      </button>
      {error && <small style={{ color: '#e03131', fontSize: 11 }}>{error}</small>}
    </span>
  );
}
