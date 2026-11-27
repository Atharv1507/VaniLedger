import { useRef, useState } from 'react';
import { UploadSimple, DownloadSimple, FileCsv } from '@phosphor-icons/react';
import { api } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

/** Pick a CSV → preview (validated server-side, nothing saved) → import. */
export default function CatalogUpload({ onImported }) {
  const { t, toast } = useApp();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);

  const choose = async (f) => {
    if (!f) return;
    setFile(f);
    setBusy(true);
    try { setPreview(await api.previewCsv(f)); } catch (e) { toast(e.message, 'error'); setFile(null); } finally { setBusy(false); }
  };

  const doImport = async () => {
    setBusy(true);
    try {
      const res = await api.importCsv(file);
      toast(t('catalog.result', res));
      setFile(null);
      setPreview(null);
      onImported?.(res);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="dropzone" data-drag={drag}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files?.[0]); }}>
        <FileCsv size={32} color="var(--green)" aria-hidden="true" />
        <button type="button" className="btn btn--primary btn--sm" onClick={() => input.current?.click()} disabled={busy}><UploadSimple size={16} aria-hidden="true" />{t('catalog.upload')}</button>
        <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => choose(e.target.files?.[0])} aria-label={t('catalog.drop')} />
        <span>{t('catalog.hint')}</span>
        <a className="btn btn--ghost btn--sm" href="/api/catalog/sample.csv" download><DownloadSimple size={16} aria-hidden="true" />{t('catalog.sample')}</a>
      </div>
      {preview && (
        <div className="card" style={{ padding: 12, display: 'grid', gap: 8 }}>
          <strong style={{ fontSize: 'var(--fs-sm)' }}>{file?.name} · {t('catalog.preview', { n: preview.validCount })}</strong>
          <div className="table-ish">
            {preview.rows.map((r) => (
              <div key={r.sku} style={{ fontSize: 'var(--fs-xs)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span><span className="prod__sku">{r.sku}</span> {r.name}</span><span style={{ color: 'var(--ink-3)' }}>{r.aliases.slice(0, 2).join(', ')}</span>
              </div>
            ))}
          </div>
          {preview.errors.length > 0 && (
            <div>
              <strong style={{ fontSize: 'var(--fs-xs)', color: 'var(--red)' }}>{t('catalog.errors')}</strong>
              <ul className="errors">{preview.errors.slice(0, 6).map((e) => <li key={`${e.row}-${e.reason}`}>Row {e.row}: {e.reason}</li>)}</ul>
            </div>
          )}
          <button type="button" className="btn btn--primary" onClick={doImport} disabled={busy || !preview.validCount}>{t('catalog.import', { n: preview.validCount })}</button>
        </div>
      )}
    </div>
  );
}
