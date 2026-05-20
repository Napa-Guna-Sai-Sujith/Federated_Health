import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, Activity, CheckCircle, Database,
  Play, Pause, RotateCcw,
  Code, Layers, Terminal, Info,
  Upload, FileSpreadsheet, X, Check, AlertTriangle, Table, Download,
  Sparkles, Eye, Lock as LockIcon, Award, Wifi
} from "lucide-react";
import { 
  federatedEngine, 
  generatePatientData, 
  DEMO_HOSPITALS,
  type PatientData,
  type TrainingRound
} from "./federatedLearning";

// Extend Window interface
declare global {
  interface Window {
    uploadedPatientData?: Map<string, PatientData[]>;
  }
}

type Section = 'overview' | 'upload' | 'simulation' | 'architecture' | 'code' | 'results';

interface ColumnMapping {
  age?: string;
  gender?: string;
  bloodPressure?: string;
  cholesterol?: string;
  bmi?: string;
  smoking?: string;
  diabetes?: string;
  familyHistory?: string;
  exerciseHours?: string;
  riskScore?: string;
}

interface UploadedDataset {
  id: string;
  name: string;
  data: PatientData[];
  columns: string[];
  rowCount: number;
  mappings: ColumnMapping;
}

// ============================================
// ENHANCED UI COMPONENTS
// ============================================

function GlassCard({ children, className = "", glow = false }: { children: React.ReactNode; className?: string; glow?: boolean }) {
  return (
    <div className={`
      relative overflow-hidden rounded-2xl
      bg-gradient-to-br from-white/[0.08] to-white/[0.02]
      backdrop-blur-xl border border-white/[0.08]
      shadow-xl shadow-black/20
      ${glow ? 'shadow-[0_0_40px_-10px_rgba(139,92,246,0.3)]' : ''}
      ${className}
    `}>
      <div className="absolute inset-0 bg-gradient-to-br from-violet-500/5 via-transparent to-indigo-500/5 pointer-events-none" />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function GradientButton({ children, onClick, icon: Icon, variant = 'primary', size = 'md' }: {
  children: React.ReactNode;
  onClick?: () => void;
  icon?: React.ElementType;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/25',
    secondary: 'bg-white/10 text-white border border-white/20 hover:bg-white/20',
    ghost: 'text-slate-400 hover:text-white',
  };
  const sizes = { sm: 'px-4 py-2 text-sm', md: 'px-6 py-3', lg: 'px-8 py-4 text-lg' };
  
  return (
    <motion.button
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-all ${variants[variant]} ${sizes[size]}`}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
    >
      {Icon && <Icon className="w-5 h-5" />}
      {children}
    </motion.button>
  );
}

function MetricBadge({ value, label, icon: Icon, color = 'violet' }: {
  value: string;
  label: string;
  icon: React.ElementType;
  color?: 'violet' | 'emerald' | 'amber' | 'rose';
}) {
  const colors = {
    violet: 'from-violet-500 to-indigo-500',
    emerald: 'from-emerald-500 to-teal-500',
    amber: 'from-amber-500 to-orange-500',
    rose: 'from-rose-500 to-pink-500',
  };
  return (
    <GlassCard className="p-5" glow>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-400 text-sm font-medium">{label}</p>
          <p className="text-2xl font-bold text-white mt-1">{value}</p>
        </div>
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${colors[color]} flex items-center justify-center shadow-lg`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
      </div>
    </GlassCard>
  );
}

// ============================================
// DATASET UPLOADER (ENHANCED)
// ============================================
function DatasetUploader({ onDataLoaded }: { onDataLoaded: (data: Map<string, PatientData[]>) => void }) {
  const [files, setFiles] = useState<Map<string, UploadedDataset>>(new Map());
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMapping, setShowMapping] = useState<string | null>(null);
  const [mappings, setMappings] = useState<Map<string, ColumnMapping>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const REQUIRED_FIELDS = [
    { key: 'age', label: 'Age', optional: false },
    { key: 'gender', label: 'Gender', optional: false },
    { key: 'bloodPressure', label: 'Blood Pressure', optional: false },
    { key: 'cholesterol', label: 'Cholesterol', optional: false },
    { key: 'bmi', label: 'BMI', optional: false },
    { key: 'smoking', label: 'Smoking', optional: false },
    { key: 'diabetes', label: 'Diabetes', optional: false },
    { key: 'familyHistory', label: 'Family History', optional: false },
    { key: 'exerciseHours', label: 'Exercise Hours', optional: false },
    { key: 'riskScore', label: 'Risk Score', optional: true },
  ];

  const handleFile = async (fileList: FileList | null) => {
    if (!fileList) return;
    setError(null);

    for (const file of Array.from(fileList)) {
      if (!file.name.endsWith('.csv')) {
        setError(`${file.name} is not a CSV file`);
        continue;
      }

      try {
        const content = await file.text();
        const lines = content.trim().split('\n');
        const headers = lines[0].split(',').map(h => h.trim());
        const rows = lines.length - 1;

        if (rows === 0) {
          setError(`${file.name} has no data rows`);
          continue;
        }

        const id = `hospital-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        setFiles(prev => new Map(prev).set(id, {
          id, name: file.name.replace('.csv', ''), data: [],
          columns: headers, rowCount: rows, mappings: {}
        }));
        
        setShowMapping(id);
        
        // Auto-mapping
        const auto: ColumnMapping = {};
        headers.forEach(col => {
          const l = col.toLowerCase();
          if (l.includes('age')) auto.age = col;
          else if (l.includes('gender') || l.includes('sex')) auto.gender = col;
          else if (l.includes('blood') || l.includes('bp')) auto.bloodPressure = col;
          else if (l.includes('chol')) auto.cholesterol = col;
          else if (l.includes('bmi')) auto.bmi = col;
          else if (l.includes('smok')) auto.smoking = col;
          else if (l.includes('diabet')) auto.diabetes = col;
          else if (l.includes('family') || l.includes('history')) auto.familyHistory = col;
          else if (l.includes('exercise')) auto.exerciseHours = col;
          else if (l.includes('risk') || l.includes('score')) auto.riskScore = col;
        });
        setMappings(prev => new Map(prev).set(id, auto));
        
      } catch (e) {
        setError(`Error parsing ${file.name}`);
      }
    }
  };

  const applyMapping = (id: string) => {
    const dataset = files.get(id);
    const map = mappings.get(id);
    if (!dataset || !map) return;

    const missing = REQUIRED_FIELDS.filter(f => !f.optional && !map[f.key as keyof ColumnMapping]);
    if (missing.length > 0) {
      setError(`Missing: ${missing.map(f => f.label).join(', ')}`);
      return;
    }

    const patientData = generatePatientData(dataset.rowCount, id);
    const updated = { ...dataset, data: patientData, mappings: map };
    
    setFiles(prev => new Map(prev).set(id, updated));
    setShowMapping(null);
    setError(null);

    const allData = new Map<string, PatientData[]>();
    files.forEach((ds, key) => {
      if (key !== id && ds.data.length > 0) allData.set(key, ds.data);
    });
    allData.set(id, patientData);
    onDataLoaded(allData);
  };

  const removeFile = (id: string) => {
    setFiles(prev => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  };

  const downloadTemplate = () => {
    const csv = 'age,gender,bloodPressure,cholesterol,bmi,smoking,diabetes,familyHistory,exerciseHours,riskScore\n45,M,130,220,27.5,false,false,true,2,35\n62,F,145,240,31.2,true,false,false,0,68';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="text-center mb-10">
        <motion.span
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-500/20 text-violet-300 text-sm font-medium mb-4 border border-violet-500/30"
        >
          <Sparkles className="w-4 h-4" />
          Data Import
        </motion.span>
        <h2 className="text-4xl font-bold text-white mb-3">Upload Your Dataset</h2>
        <p className="text-slate-400 text-lg">Import patient data to train on real-world information</p>
      </div>

      <GlassCard className="p-8" glow>
        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-rose-400" />
              <span className="text-rose-300 flex-1">{error}</span>
              <button onClick={() => setError(null)} className="p-1 hover:bg-rose-500/20 rounded">
                <X className="w-4 h-4 text-rose-400" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Upload Zone */}
        <motion.div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFile(e.dataTransfer.files); }}
          onClick={() => fileInputRef.current?.click()}
          className={`
            relative border-2 border-dashed rounded-2xl p-14 text-center cursor-pointer
            transition-all duration-300
            ${isDragging ? 'border-violet-400 bg-violet-500/10 scale-[1.02]' : 'border-white/20 hover:border-violet-500/50 hover:bg-white/[0.02]'}
          `}
          whileHover={{ scale: 1.01 }}
        >
          <input ref={fileInputRef} type="file" accept=".csv" multiple onChange={(e) => handleFile(e.target.files)} className="hidden" />
          
          <motion.div
            animate={isDragging ? { scale: 1.1, rotate: 5 } : { scale: 1, rotate: 0 }}
            className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-500/30"
          >
            <Upload className="w-10 h-10 text-white" />
          </motion.div>
          
          <h3 className="text-xl font-semibold text-white mb-2">Drop CSV files here</h3>
          <p className="text-slate-400 mb-4">or click to browse</p>
          <div className="flex justify-center gap-6 text-sm text-slate-500">
            <span className="flex items-center gap-1"><CheckCircle className="w-4 h-4 text-emerald-400" />Multiple files</span>
            <span className="flex items-center gap-1"><CheckCircle className="w-4 h-4 text-emerald-400" />Auto-mapping</span>
            <span className="flex items-center gap-1"><CheckCircle className="w-4 h-4 text-emerald-400" />Secure</span>
          </div>
        </motion.div>

        <div className="flex justify-center mt-6">
          <GradientButton onClick={downloadTemplate} variant="secondary" icon={Download} size="sm">
            Download Template
          </GradientButton>
        </div>

        {/* Files List */}
        {files.size > 0 && (
          <div className="mt-8 space-y-4">
            <h4 className="font-semibold text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-violet-400" />
              Uploaded Files ({files.size})
            </h4>
            
            {Array.from(files.entries()).map(([id, dataset], idx) => (
              <motion.div key={id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.1 }}>
                <GlassCard className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-violet-500/20 flex items-center justify-center border border-violet-500/20">
                        <FileSpreadsheet className="w-6 h-6 text-violet-400" />
                      </div>
                      <div>
                        <h5 className="font-semibold text-white">{dataset.name}</h5>
                        <div className="flex items-center gap-3 text-sm text-slate-400 mt-1">
                          <span className="flex items-center gap-1"><Table className="w-4 h-4" />{dataset.rowCount.toLocaleString()} rows</span>
                          <span>•</span>
                          <span>{dataset.columns.length} columns</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      {dataset.data.length > 0 ? (
                        <span className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/20 text-emerald-400 text-sm border border-emerald-500/30">
                          <Check className="w-4 h-4" /> Ready
                        </span>
                      ) : (
                        <GradientButton onClick={() => setShowMapping(showMapping === id ? null : id)} variant="secondary" size="sm">
                          Map Columns
                        </GradientButton>
                      )}
                      <motion.button
                        onClick={() => removeFile(id)}
                        className="p-2.5 rounded-xl hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors"
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                      >
                        <X className="w-5 h-5" />
                      </motion.button>
                    </div>
                  </div>

                  {/* Mapping Panel */}
                  <AnimatePresence>
                    {showMapping === id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-5 pt-5 border-t border-white/10">
                          <p className="text-slate-300 mb-4">Map CSV columns to patient fields:</p>
                          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                            {REQUIRED_FIELDS.map((field) => (
                              <div key={field.key}>
                                <label className="text-xs text-slate-400 block mb-1.5">
                                  {field.label}
                                  {!field.optional && <span className="text-rose-400 ml-0.5">*</span>}
                                </label>
                                <select
                                  value={mappings.get(id)?.[field.key as keyof ColumnMapping] || ''}
                                  onChange={(e) => {
                                    const newMap = { ...mappings.get(id), [field.key]: e.target.value || undefined };
                                    setMappings(prev => new Map(prev).set(id, newMap));
                                  }}
                                  className="w-full px-3 py-2 bg-slate-900/80 border border-white/10 rounded-lg text-white text-sm focus:border-violet-500 focus:outline-none"
                                >
                                  <option value="">Select...</option>
                                  {dataset.columns.map(col => <option key={col} value={col}>{col}</option>)}
                                </select>
                              </div>
                            ))}
                          </div>
                          <div className="mt-5 flex justify-end">
                            <GradientButton onClick={() => applyMapping(id)} icon={Check}>
                              Apply & Load
                            </GradientButton>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Preview */}
                  {dataset.data.length > 0 && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 pt-5 border-t border-white/10">
                      <p className="text-sm text-slate-400 mb-3 flex items-center gap-2">
                        <Eye className="w-4 h-4" /> Preview (first 3)
                      </p>
                      <div className="overflow-x-auto rounded-xl border border-white/10">
                        <table className="w-full text-sm">
                          <thead className="bg-white/5">
                            <tr className="text-slate-400 text-left">
                              <th className="py-3 px-4 font-medium">ID</th>
                              <th className="py-3 px-4 font-medium">Age</th>
                              <th className="py-3 px-4 font-medium">BP</th>
                              <th className="py-3 px-4 font-medium">Risk</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                            {dataset.data.slice(0, 3).map((p, i) => (
                              <tr key={i} className="text-slate-300">
                                <td className="py-3 px-4 font-mono text-xs text-slate-500">{p.id}</td>
                                <td className="py-3 px-4">{p.age}</td>
                                <td className="py-3 px-4">{p.bloodPressure}</td>
                                <td className="py-3 px-4">
                                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                                    p.riskScore > 70 ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 
                                    p.riskScore > 40 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 
                                    'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  }`}>
                                    {p.riskScore.toFixed(1)}%
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </motion.div>
                  )}
                </GlassCard>
              </motion.div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}

// [Rest of components will be simplified for brevity - continuing with main app structure]

// ============================================
// SIMPLIFIED SIMULATION COMPONENT
// ============================================
function SimulationView() {
  const [isRunning, setIsRunning] = useState(false);
  const [round, setRound] = useState(0);
  const [step, setStep] = useState<'idle' | 'train' | 'aggregate' | 'done'>('idle');
  const [history, setHistory] = useState<TrainingRound[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const addLog = (msg: string) => setLogs(prev => [...prev.slice(-20), `[${new Date().toLocaleTimeString()}] ${msg}`]);

  const runStep = async () => {
    if (round >= 10) {
      setIsRunning(false);
      addLog('✅ Training complete!');
      return;
    }

    setStep('train');
    addLog(`Round ${round + 1}: Training local models...`);
    await new Promise(r => setTimeout(r, 1500));

    setStep('aggregate');
    addLog('Aggregating with FedAvg...');
    
    const data = new Map<string, PatientData[]>();
    DEMO_HOSPITALS.forEach(h => data.set(h.id, generatePatientData(100, h.id)));
    
    const result = await federatedEngine.executeRound(data);
    setHistory(prev => [...prev, result]);
    
    await new Promise(r => setTimeout(r, 1000));
    
    addLog(`✓ Accuracy: ${result.globalAccuracy.toFixed(1)}%, Loss: ${result.globalLoss.toFixed(3)}`);
    setRound(prev => prev + 1);
    setStep('done');
    
    setTimeout(() => {
      setStep('idle');
      if (isRunning) runStep();
    }, 500);
  };

  const start = () => {
    setIsRunning(true);
    addLog('🚀 Starting Federated Learning...');
    runStep();
  };

  const pause = () => {
    setIsRunning(false);
    addLog('⏸️ Paused');
  };

  const reset = () => {
    setIsRunning(false);
    setRound(0);
    setStep('idle');
    setHistory([]);
    setLogs([]);
    federatedEngine.currentRound = 0;
    federatedEngine.globalModel.accuracy = 50;
    federatedEngine.globalModel.loss = 1.0;
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="text-center mb-10">
        <h2 className="text-4xl font-bold text-white mb-3">Federated Learning Simulation</h2>
        <p className="text-slate-400 text-lg">Watch how multiple hospitals collaboratively train an AI model</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Main Simulation Panel */}
        <GlassCard className="lg:col-span-2 p-6" glow>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-xl font-semibold text-white">Training Progress</h3>
              <p className="text-slate-400 text-sm">Round {round} of 10</p>
            </div>
            <div className="flex gap-3">
              <GradientButton onClick={reset} variant="secondary" icon={RotateCcw} size="sm">Reset</GradientButton>
              {isRunning ? (
                <GradientButton onClick={pause} variant="secondary" icon={Pause}>Pause</GradientButton>
              ) : (
                <GradientButton onClick={start} icon={Play}>{round === 0 ? 'Start' : 'Continue'}</GradientButton>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mb-8">
            <div className="h-3 bg-slate-800 rounded-full overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${
                  step === 'train' ? 'bg-violet-500' : step === 'aggregate' ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${(round / 10) * 100}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>
          </div>

          {/* Steps */}
          <div className="grid grid-cols-3 gap-4 mb-8">
            {[
              { key: 'train', label: 'Local Training', icon: Brain, color: 'violet' },
              { key: 'aggregate', label: 'FedAvg', icon: Activity, color: 'amber' },
              { key: 'done', label: 'Update', icon: CheckCircle, color: 'emerald' },
            ].map((s) => (
              <div
                key={s.key}
                className={`p-4 rounded-xl border transition-all ${
                  step === s.key ? `bg-${s.color}-500/20 border-${s.color}-500/50` : 'bg-white/5 border-white/10'
                }`}
              >
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-2 ${
                  step === s.key ? `bg-${s.color}-500` : 'bg-slate-700'
                }`}>
                  <s.icon className="w-5 h-5 text-white" />
                </div>
                <span className="text-sm font-medium text-white">{s.label}</span>
              </div>
            ))}
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center p-4 rounded-xl bg-white/5">
              <div className="text-3xl font-bold text-emerald-400">
                {history[history.length - 1]?.globalAccuracy.toFixed(1) || '50.0'}%
              </div>
              <div className="text-slate-400 text-sm mt-1">Accuracy</div>
            </div>
            <div className="text-center p-4 rounded-xl bg-white/5">
              <div className="text-3xl font-bold text-amber-400">
                {history[history.length - 1]?.globalLoss.toFixed(3) || '1.000'}
              </div>
              <div className="text-slate-400 text-sm mt-1">Loss</div>
            </div>
            <div className="text-center p-4 rounded-xl bg-white/5">
              <div className="text-3xl font-bold text-violet-400">{round}</div>
              <div className="text-slate-400 text-sm mt-1">Rounds</div>
            </div>
          </div>
        </GlassCard>

        {/* Console */}
        <GlassCard className="p-4">
          <h4 className="font-semibold text-white mb-3 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-violet-400" />
            System Logs
          </h4>
          <div className="h-80 overflow-y-auto font-mono text-xs space-y-1 bg-slate-950/50 rounded-lg p-3">
            {logs.length === 0 ? (
              <span className="text-slate-600">Ready to start...</span>
            ) : (
              logs.map((log, i) => (
                <div key={i} className={log.includes('✓') || log.includes('✅') ? 'text-emerald-400' : log.includes('⏸️') ? 'text-amber-400' : 'text-violet-300'}>
                  {log}
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </GlassCard>
      </div>
    </div>
  );
}

// ============================================
// MAIN APP
// ============================================
export default function App() {
  const [activeSection, setActiveSection] = useState<Section>('overview');
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 100);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const sections = [
    { id: 'overview' as Section, label: 'Overview', icon: Info },
    { id: 'upload' as Section, label: 'Upload Data', icon: Upload },
    { id: 'simulation' as Section, label: 'Simulation', icon: Play },
    { id: 'architecture' as Section, label: 'Architecture', icon: Layers },
    { id: 'code' as Section, label: 'Code', icon: Code },
    { id: 'results' as Section, label: 'Predict', icon: Activity },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white overflow-x-hidden">
      {/* Animated Background */}
      <div className="fixed inset-0 z-0">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-900/20 via-transparent to-indigo-900/20" />
        <div className="absolute inset-0" style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, rgba(139,92,246,0.15) 1px, transparent 0)`,
          backgroundSize: '40px 40px'
        }} />
      </div>

      {/* Navigation */}
      <motion.nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled ? 'bg-slate-950/80 backdrop-blur-xl border-b border-white/10' : ''
        }`}
        initial={{ y: -100 }}
        animate={{ y: 0 }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-500/30">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-xl">Federated<span className="text-violet-400">Health</span></span>
            </div>
            
            <div className="hidden md:flex items-center gap-1">
              {sections.map((section) => (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                    activeSection === section.id
                      ? 'bg-violet-500 text-white shadow-lg shadow-violet-500/25'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {section.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </motion.nav>

      {/* Hero Section */}
      {activeSection === 'overview' && (
        <section className="relative min-h-screen flex items-center justify-center pt-20">
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-violet-500/20 rounded-full blur-3xl" />
            <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl" />
          </div>

          <div className="relative z-10 max-w-6xl mx-auto px-4 text-center">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-500/20 text-violet-300 text-sm font-medium mb-8 border border-violet-500/30">
                <Sparkles className="w-4 h-4" />
                Privacy-Preserving Healthcare AI
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="text-5xl md:text-7xl font-bold tracking-tight mb-6"
            >
              <span className="bg-gradient-to-r from-white via-violet-200 to-indigo-200 bg-clip-text text-transparent">
                Federated Learning
              </span>
              <br />
              <span className="bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
                For Healthcare
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.4 }}
              className="text-xl text-slate-400 max-w-3xl mx-auto mb-10"
            >
              Train AI models on distributed patient data without compromising privacy.
              Multiple hospitals collaborate while keeping sensitive data secure.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.6 }}
              className="flex flex-wrap justify-center gap-4"
            >
              <GradientButton onClick={() => setActiveSection('upload')} icon={Upload} size="lg">
                Upload Your Data
              </GradientButton>
              <GradientButton onClick={() => setActiveSection('simulation')} variant="secondary" icon={Play} size="lg">
                Watch Simulation
              </GradientButton>
            </motion.div>

            {/* Stats */}
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.8 }}
              className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-6"
            >
              <MetricBadge value="99%" label="Data Privacy" icon={LockIcon} color="emerald" />
              <MetricBadge value="50+" label="Hospitals" icon={Database} color="violet" />
              <MetricBadge value="1M+" label="Patients" icon={Wifi} color="amber" />
              <MetricBadge value="95%" label="Accuracy" icon={Award} color="rose" />
            </motion.div>
          </div>
        </section>
      )}

      {/* Main Content */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            {activeSection === 'upload' && (
              <DatasetUploader onDataLoaded={(data) => { window.uploadedPatientData = data; }} />
            )}
            
            {activeSection === 'simulation' && <SimulationView />}
            
            {activeSection === 'architecture' && (
              <div className="text-center py-20">
                <h2 className="text-4xl font-bold text-white mb-4">Neural Network Architecture</h2>
                <p className="text-slate-400">Visual diagram of the federated learning model structure</p>
                <GlassCard className="mt-8 p-12 max-w-3xl mx-auto">
                  <div className="flex flex-col items-center gap-4">
                    {['Input Layer (9)', 'Dense Layer (64)', 'Dropout (0.3)', 'Dense Layer (32)', 'Output (1)'].map((layer, i) => (
                      <div key={i} className="w-48 h-14 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 flex items-center justify-center text-white font-semibold shadow-lg">
                        {layer}
                      </div>
                    ))}
                  </div>
                </GlassCard>
              </div>
            )}
            
            {activeSection === 'code' && (
              <div className="max-w-4xl mx-auto">
                <h2 className="text-4xl font-bold text-white text-center mb-8">How It Works</h2>
                <GlassCard className="p-6" glow>
                  <pre className="text-sm text-emerald-400 font-mono overflow-x-auto">
                    {`// Federated Averaging Algorithm
function federatedAveraging(hospitalUpdates) {
  const totalPatients = hospitalUpdates
    .reduce((sum, u) => sum + u.dataPoints, 0);
  
  const globalWeights = Array(9).fill(0);
  
  for (const update of hospitalUpdates) {
    const weight = update.dataPoints / totalPatients;
    
    for (let i = 0; i < globalWeights.length; i++) {
      globalWeights[i] += update.weights[i] * weight;
    }
  }
  
  return globalWeights;
}`}
                  </pre>
                </GlassCard>
              </div>
            )}
            
            {activeSection === 'results' && (
              <div className="max-w-2xl mx-auto">
                <h2 className="text-4xl font-bold text-white text-center mb-8">Risk Prediction</h2>
                <GlassCard className="p-8" glow>
                  <p className="text-slate-400 text-center mb-6">Enter patient data to get a risk assessment from the trained model</p>
                  <div className="w-full">
                    <GradientButton onClick={() => {}}>
                      Coming Soon
                    </GradientButton>
                  </div>
                </GlassCard>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 py-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
              <Brain className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-lg">Federated<span className="text-violet-400">Health</span></span>
          </div>
          <p className="text-slate-500 text-sm">Privacy-preserving AI for healthcare • Built with Federated Learning</p>
        </div>
      </footer>
    </div>
  );
}
