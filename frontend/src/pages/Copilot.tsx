import { useState, useEffect, useRef } from 'react';
import { api } from '../lib/api';

interface Message {
  id: number;
  type: 'user' | 'assistant';
  content: string;
  data?: any;
  timestamp: Date;
}

export default function Copilot() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentEvidence, setCurrentEvidence] = useState<any>(null);


  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  
  useEffect(() => {
    const loadDocs = async () => {
      try {
        const res = await api.documents.list(1, 100);
        const readyDocs = (res.documents || []).filter((d: any) => d.status === 'ready');
        setDocuments(readyDocs);
      } catch {}
      setLoadingDocs(false);
    };
    loadDocs();
  }, []);


  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleDocChange = (docId: number | null) => {
    setSelectedDocId(docId);
    setMessages([]);
    setCurrentEvidence(null);
    setInput('');
  };

  const sendQuery = async () => {
    if (!input.trim() || loading || !selectedDocId) return;
    const query = input.trim();
    setInput('');

    const userMsg: Message = { id: Date.now(), type: 'user', content: query, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await api.copilot.query({
        query,
        include_graph: true,
        include_tribal: true,
        context_filters: { document_id: selectedDocId }
      });
      const aiMsg: Message = {
        id: Date.now() + 1, type: 'assistant',
        content: res.answer, data: res, timestamp: new Date()
      };
      setMessages(prev => [...prev, aiMsg]);
      setCurrentEvidence(res);
    } catch (err: any) {
      const errMsg: Message = {
        id: Date.now() + 1, type: 'assistant',
        content: `Error: ${err.message}`, timestamp: new Date()
      };
      setMessages(prev => [...prev, errMsg]);
    }
    setLoading(false);
  };

  const confidenceColor = (c: number) =>
    c >= 0.7 ? 'var(--accent-emerald)' : c >= 0.4 ? 'var(--accent-amber)' : 'var(--accent-rose)';

  const selectedDocName = documents.find(d => d.id === selectedDocId)?.original_filename || '';

  const suggestions = selectedDocId ? [
    `What are the key findings in this document?`,
    `What equipment is mentioned?`,
    `What safety procedures are described?`,
    `Summarize the compliance requirements`,
    `What maintenance recommendations exist?`,
  ] : [];

  return (
    <div className="copilot-container">
      <div className="copilot-chat">
        <div className="copilot-messages">

          {/* ── No document selected: show file picker ── */}
          {!selectedDocId && (
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <div style={{ fontSize: 56, marginBottom: 16 }}>📂</div>
              <h3 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
                Which document should I analyze?
              </h3>
              <p style={{
                color: 'var(--text-muted)', fontSize: 14, marginBottom: 24,
                maxWidth: 460, margin: '0 auto 24px'
              }}>
                Select a document below. My answers will be based exclusively on the content of that file.
              </p>

              {loadingDocs ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}>
                  <div className="spinner" />
                </div>
              ) : documents.length === 0 ? (
                <div style={{
                  padding: '24px', background: 'rgba(239, 68, 68, 0.06)',
                  border: '1px solid rgba(239, 68, 68, 0.15)', borderRadius: 'var(--radius-lg)',
                  maxWidth: 400, margin: '0 auto'
                }}>
                  <div style={{ fontSize: 32, marginBottom: 8 }}>📑</div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    No documents found. Upload files on the <strong>Documents</strong> page first.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 8, maxWidth: 500, margin: '0 auto' }}>
                  {documents.map(doc => (
                    <button
                      key={doc.id}
                      className="btn btn-secondary"
                      onClick={() => handleDocChange(doc.id)}
                      style={{
                        textAlign: 'left', justifyContent: 'flex-start', padding: '14px 18px',
                        display: 'flex', alignItems: 'center', gap: 14
                      }}
                    >
                      <span style={{ fontSize: 22 }}>📄</span>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{doc.original_filename}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                          {doc.file_type.toUpperCase()} &bull; {doc.entity_count || 0} entities &bull; {new Date(doc.uploaded_at).toLocaleDateString()}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Document selected, no messages yet: welcome ── */}
          {selectedDocId && messages.length === 0 && (
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>🤖</div>
              <h3 style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
                Ask me about this document
              </h3>
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '8px 16px', background: 'rgba(99, 102, 241, 0.08)',
                border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: 'var(--radius-md)',
                marginBottom: 24, fontSize: 13, fontWeight: 600
              }}>
                📄 {selectedDocName}
                <button
                  onClick={() => handleDocChange(null)}
                  style={{
                    background: 'rgba(239, 68, 68, 0.12)', border: 'none', borderRadius: 4,
                    color: 'var(--accent-rose)', cursor: 'pointer', padding: '2px 8px',
                    fontSize: 10, fontWeight: 700
                  }}
                >
                  Change
                </button>
              </div>
              <p style={{
                color: 'var(--text-muted)', fontSize: 13, maxWidth: 400,
                margin: '0 auto 20px', lineHeight: 1.6
              }}>
                I'll answer questions using only the content from this file — with full evidence trails and confidence scores.
              </p>
              <div style={{ display: 'grid', gap: 8, maxWidth: 500, margin: '0 auto' }}>
                {suggestions.map((q, i) => (
                  <button
                    key={i} className="btn btn-secondary btn-sm"
                    onClick={() => setInput(q)}
                    style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                  >
                    💡 {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Chat messages ── */}
          {messages.map(msg => (
            <div key={msg.id} style={{ marginBottom: 20, animation: 'fadeIn 0.3s ease' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                  background: msg.type === 'user' ? 'var(--gradient-primary)' : 'rgba(16, 185, 129, 0.15)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14
                }}>
                  {msg.type === 'user' ? '👤' : '🤖'}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 600 }}>
                    {msg.type === 'user' ? 'You' : 'OpsMind AI'} &bull; {msg.timestamp.toLocaleTimeString()}
                  </div>

                  {msg.type === 'assistant' && msg.data ? (
                    <div className="answer-card">
                      <div className="answer-text">{msg.content}</div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>CONFIDENCE</span>
                          <span style={{ fontSize: 14, fontWeight: 800, color: confidenceColor(msg.data.confidence) }}>
                            {Math.round(msg.data.confidence * 100)}%
                          </span>
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>&bull;</span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{msg.data.response_time_ms}ms</span>
                        {!msg.data.evidence_sufficient && (
                          <span className="badge badge-warning">Low Evidence</span>
                        )}
                      </div>

                      <div className="confidence-bar">
                        <div className="confidence-bar-fill" style={{ width: `${msg.data.confidence * 100}%`, background: confidenceColor(msg.data.confidence) }} />
                      </div>

                      {msg.data.reasoning && (
                        <div style={{
                          marginTop: 12, padding: '10px 12px', background: 'var(--bg-glass)',
                          borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)'
                        }}>
                          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>REASONING</div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{msg.data.reasoning}</div>
                        </div>
                      )}

                      {msg.data.sources?.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>SOURCES</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {msg.data.sources.map((src: any, i: number) => (
                              <span key={i} className="source-chip">
                                📄 {src.document_name}
                                {src.page_numbers?.length > 0 && <span style={{ opacity: 0.7 }}> p.{src.page_numbers.join(',')}</span>}
                                <span style={{ color: confidenceColor(src.relevance_score), fontWeight: 700 }}>
                                  {Math.round(src.relevance_score * 100)}%
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{
                      fontSize: 14, lineHeight: 1.7,
                      color: msg.type === 'user' ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}>
                      {msg.content}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 0' }}>
              <div className="spinner" style={{ width: 24, height: 24 }} />
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Searching <strong>{selectedDocName}</strong>...
              </span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* ── Input Area ── */}
        <div className="copilot-input-area">
          {selectedDocId ? (
            <>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '4px 10px', background: 'rgba(99, 102, 241, 0.08)',
                border: '1px solid rgba(99, 102, 241, 0.15)', borderRadius: 'var(--radius-sm)',
                fontSize: 11, fontWeight: 600, color: 'var(--accent-indigo)',
                whiteSpace: 'nowrap', flexShrink: 0
              }}>
                📄 {selectedDocName.length > 20 ? selectedDocName.substring(0, 18) + '...' : selectedDocName}
                <button
                  onClick={() => handleDocChange(null)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--text-muted)', fontSize: 12, padding: 0, marginLeft: 2
                  }}
                  title="Change document"
                >✕</button>
              </div>
              <input
                className="input"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendQuery()}
                placeholder={`Ask about ${selectedDocName}...`}
                disabled={loading}
              />
              <button className="btn btn-primary" onClick={sendQuery} disabled={loading}>
                {loading ? '⏳' : '🔍'} Ask
              </button>
            </>
          ) : (
            <div style={{
              flex: 1, textAlign: 'center', padding: '10px',
              fontSize: 13, color: 'var(--text-muted)'
            }}>
              👆 Select a document above to start asking questions
            </div>
          )}
        </div>
      </div>

      {/* ── Evidence Panel ── */}
      <div className="evidence-panel">
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>📋 Evidence Trail</h3>

        {selectedDocId && (
          <div style={{
            padding: '8px 12px', marginBottom: 16,
            background: 'rgba(99, 102, 241, 0.06)', border: '1px solid rgba(99, 102, 241, 0.15)',
            borderRadius: 'var(--radius-md)', fontSize: 11
          }}>
            <div style={{ fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-indigo)', marginBottom: 2 }}>
              Scoped To
            </div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>📄 {selectedDocName}</div>
          </div>
        )}

        {currentEvidence ? (
          <div style={{ display: 'grid', gap: 14 }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                SOURCE BREAKDOWN
              </div>
              {Object.entries(currentEvidence.source_breakdown || {}).map(([type, count]: any) => (
                <div key={type} style={{
                  display: 'flex', justifyContent: 'space-between', padding: '6px 0',
                  borderBottom: '1px solid var(--border-primary)', fontSize: 13
                }}>
                  <span style={{ textTransform: 'capitalize' }}>{type.replace('_', ' ')}</span>
                  <span className="badge badge-primary">{count}</span>
                </div>
              ))}
            </div>

            {currentEvidence.graph_nodes?.length > 0 && (
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                  LINKED GRAPH NODES
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {currentEvidence.graph_nodes.map((node: any, i: number) => (
                    <div key={i} style={{
                      padding: '8px 10px', background: 'var(--bg-glass)',
                      borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)'
                    }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{node.label}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {node.node_type} &bull; {node.relationship}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{
              padding: '10px', background: 'var(--bg-glass)',
              borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)'
            }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                QUERY ID
              </div>
              <div style={{ fontSize: 12, fontFamily: 'monospace' }}>#{currentEvidence.query_id}</div>
            </div>
          </div>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 30 }}>
            {selectedDocId ? 'Ask a question to see evidence trail' : 'Select a document to get started'}
          </div>
        )}
      </div>
    </div>
  );
}
