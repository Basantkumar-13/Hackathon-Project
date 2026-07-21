import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../lib/api';

export default function Documents() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [entities, setEntities] = useState<any[]>([]);
  const [category, setCategory] = useState('');
  const [department, setDepartment] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadDocuments = useCallback(async () => {
    try {
      const res = await api.documents.list();
      setDocuments(res.documents || []);
    } catch { }
    setLoading(false);
  }, []);

  useEffect(() => { loadDocuments(); }, [loadDocuments]);

  const handleUpload = async (files: FileList) => {
    setUploadError('');
    setUploading(true);
    for (const file of Array.from(files)) {
      try {
        await api.documents.upload(file, category || undefined, department || undefined);
      } catch (err: any) {
        console.error('Upload failed:', err);
        setUploadError(err.message || 'Upload failed. Please check the backend and try again.');
      }
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    loadDocuments();
    setTimeout(loadDocuments, 3000);
    setTimeout(loadDocuments, 8000);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length) handleUpload(e.dataTransfer.files);
  };

  const viewEntities = async (doc: any) => {
    setSelectedDoc(doc);
    try {
      const res = await api.documents.getEntities(doc.id);
      setEntities(res);
    } catch { setEntities([]); }
  };

  const confirmAndDelete = async (docId: number) => {
    try {
      await api.documents.delete(docId);
      setDeletingId(null);
      if (selectedDoc?.id === docId) {
        setSelectedDoc(null);
        setEntities([]);
      }
      await loadDocuments();
    } catch (err: any) {
      console.error('Delete failed:', err);
      alert('Failed to delete document: ' + (err.message || 'Unknown error'));
      setDeletingId(null);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = { ready: 'badge-success', processing: 'badge-warning', pending: 'badge-info', error: 'badge-danger' };
    return <span className={`badge ${map[status] || 'badge-info'}`}>{status}</span>;
  };

  const entityTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      equipment: 'var(--accent-indigo)', date: 'var(--accent-cyan)', failure_mode: 'var(--accent-rose)',
      temperature: 'var(--accent-amber)', pressure: 'var(--accent-orange)', department: 'var(--accent-emerald)',
      regulatory_clause: 'var(--accent-violet)', person: 'var(--accent-cyan)', safety_reference: 'var(--accent-rose)',
    };
    return colors[type] || 'var(--text-secondary)';
  };

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: selectedDoc ? '1fr 400px' : '1fr', gap: 24 }}>
        <div>
          {uploadError && (
            <div style={{
              padding: '12px 16px', background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)',
              color: 'var(--accent-rose)', fontSize: 13, marginBottom: 16,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <span>⚠️ {uploadError}</span>
              <button onClick={() => setUploadError('')} style={{ background: 'none', border: 'none', color: 'currentColor', cursor: 'pointer', fontSize: 14 }}>✕</button>
            </div>
          )}

          <div
            className={`upload-zone ${dragOver ? 'dragover' : ''}`}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{ marginBottom: 24 }}
          >
            <div className="upload-icon">{uploading ? '⏳' : '📁'}</div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.csv,.xlsx,.xls,.png,.jpg,.jpeg,.tiff,.bmp"
              onChange={e => { if (e.target.files?.length) handleUpload(e.target.files); }}
              style={{ display: 'none' }}
            />
            <h3>{uploading ? 'Uploading...' : 'Drop files here or click to upload'}</h3>
            <p>Supports PDF, DOCX, TXT, CSV, XLSX, PNG, JPG</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 16 }}>
              <select className="input" style={{ width: 160, padding: '6px 10px', fontSize: 12 }} value={category} onClick={e => e.stopPropagation()} onChange={e => setCategory(e.target.value)}>
                <option value="">Category</option>
                <option value="sop">SOP</option>
                <option value="inspection">Inspection Report</option>
                <option value="incident">Incident Report</option>
                <option value="manual">Equipment Manual</option>
                <option value="regulatory">Regulatory</option>
                <option value="maintenance">Maintenance Log</option>
              </select>
              <select className="input" style={{ width: 160, padding: '6px 10px', fontSize: 12 }} value={department} onClick={e => e.stopPropagation()} onChange={e => setDepartment(e.target.value)}>
                <option value="">Department</option>
                <option value="maintenance">Maintenance</option>
                <option value="operations">Operations</option>
                <option value="safety">Safety</option>
                <option value="quality">Quality</option>
                <option value="engineering">Engineering</option>
              </select>
            </div>
            {uploadError && (
              <div style={{ marginTop: 14, color: 'var(--accent-rose)', fontSize: 13, fontWeight: 600 }}>
                {uploadError}
              </div>
            )}
          </div>

          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>
          ) : documents.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">📑</div>
              <h3>No documents yet</h3>
              <p>Upload industrial documents to get started with knowledge extraction</p>
            </div>
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Type</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Entities</th>
                    <th>Uploaded</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map(doc => (
                    <tr key={doc.id} style={{ cursor: 'pointer' }} onClick={() => viewEntities(doc)}>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)', maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {doc.original_filename}
                      </td>
                      <td><span className="badge badge-info">{doc.file_type.toUpperCase()}</span></td>
                      <td>{doc.category || '—'}</td>
                      <td>{statusBadge(doc.status)}</td>
                      <td>{doc.entity_count || 0}</td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(doc.uploaded_at).toLocaleDateString()}</td>
                      <td>
                        {deletingId === doc.id ? (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <button className="btn btn-sm btn-danger" style={{ fontSize: 11, padding: '4px 8px' }} onClick={e => { e.stopPropagation(); confirmAndDelete(doc.id); }}>
                              Delete?
                            </button>
                            <button className="btn btn-sm btn-secondary" style={{ fontSize: 11, padding: '4px 8px' }} onClick={e => { e.stopPropagation(); setDeletingId(null); }}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button className="btn btn-sm btn-secondary" title="Reprocess" onClick={e => { e.stopPropagation(); api.documents.reprocess(doc.id).then(loadDocuments); }}>
                              🔄
                            </button>
                            <button className="btn btn-sm btn-danger" title="Delete" style={{ padding: '6px 10px' }} onClick={e => { e.stopPropagation(); setDeletingId(doc.id); }}>
                              🗑️
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedDoc && (
          <div className="card animate-slideIn" style={{ height: 'fit-content', maxHeight: '80vh', overflow: 'auto' }}>
            <div className="card-header">
              <div className="card-title">🔍 Extracted Entities</div>
              <button className="header-btn" onClick={() => setSelectedDoc(null)} style={{ width: 28, height: 28, fontSize: 12 }}>✕</button>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>{selectedDoc.original_filename}</p>

            {entities.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>
                {selectedDoc.status === 'processing' ? 'Processing...' : 'No entities found'}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {entities.map((ent: any) => (
                  <div key={ent.id} style={{ padding: '10px 12px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: entityTypeColor(ent.entity_type), letterSpacing: '0.05em' }}>
                        {ent.entity_type.replace('_', ' ')}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>• {Math.round(ent.confidence * 100)}% conf</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{ent.entity_value}</div>
                    {ent.context_snippet && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.4 }}>
                        ...{ent.context_snippet.slice(0, 120)}...
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
