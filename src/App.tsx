import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  getDocs,
  setDoc,
  deleteDoc,
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { 
  Menu, 
  User as UserIcon, 
  Home as HomeIcon, 
  Library as LibraryIcon, 
  LayoutDashboard, 
  Play, 
  X, 
  Activity, 
  Pause, 
  Bell,
  Quote,
  Zap,
  Brain,
  Shield,
  Trophy,
  Leaf,
  Settings,
  LogOut,
  Trash2,
  Upload
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { auth, db, storageTest, signIn, logOut, handleFirestoreError, OperationType } from './firebase';
import { UserProfile, Session, UserProgress } from './types';
import { INITIAL_SESSIONS, BREATHING_TECHNIQUE } from './constants';
import { cn } from './lib/utils';

// --- Contexts ---
interface AppContextType {
  user: User | null;
  profile: UserProfile | null;
  sessions: Session[];
  loading: boolean;
  activeSession: Session | null;
  setActiveSession: (session: Session | null) => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  sosOpen: boolean;
  setSosOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};

// --- Components ---

const Button = ({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button 
    className={cn(
      "px-6 py-2 text-xs font-bold uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 cursor-pointer",
      className
    )} 
    {...props} 
  />
);

const SOSModal = () => {
  const { sosOpen, setSosOpen } = useApp();
  if (!sosOpen) return null;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-6 backdrop-blur-xl"
    >
      <div className="relative w-full max-w-lg bg-surface p-8 border border-outline-variant/20 space-y-8 shadow-2xl">
        <button 
          onClick={() => setSosOpen(false)}
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary cursor-pointer z-10"
          aria-label="Cerrar"
        >
          <X size={24} />
        </button>
        
        <div className="text-center space-y-4">
          <div className="flex justify-center">
            <div className="sos-pulse power-gradient p-6 rounded-full">
              <Activity size={48} className="text-on-primary" />
            </div>
          </div>
          <h2 className="font-headline text-4xl font-extrabold tracking-tighter uppercase">Intervención Inmediata</h2>
        </div>

        <div className="bg-surface-container-high p-6 border-l-4 border-primary overflow-y-auto max-h-[50vh]">
          <div className="prose prose-invert prose-sm max-w-none text-on-surface-variant leading-relaxed">
            <ReactMarkdown>{BREATHING_TECHNIQUE}</ReactMarkdown>
          </div>
        </div>

        <div className="space-y-4">
          <Button 
            onClick={() => setSosOpen(false)}
            className="w-full power-gradient text-on-primary py-4 text-sm"
          >
            He recuperado el control
          </Button>
          <button 
            onClick={() => setSosOpen(false)}
            className="w-full text-on-surface-variant text-[10px] uppercase tracking-widest hover:text-primary transition-colors cursor-pointer"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    </motion.div>
  );
};

const AudioPlayer = () => {
  const { activeSession, isPlaying, setIsPlaying, setActiveSession } = useApp();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [progress, setProgress] = useState(0);

  // Cuando cambia la sesión, carga el nuevo audio
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (activeSession?.type === 'audio' && activeSession.contentUrl) {
      audio.src = activeSession.contentUrl;
      audio.load();
    } else {
      audio.pause();
      audio.src = '';
    }
  }, [activeSession?.contentUrl]);

  // Controla play/pause
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.play().catch(err => {
        console.error("Error al reproducir:", err);
        setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  if (!activeSession || activeSession.type !== 'audio') return null;

  return (
    <motion.div 
      initial={{ y: 100 }}
      animate={{ y: 0 }}
      className="fixed bottom-24 left-6 right-6 z-50 bg-surface-container-high border border-outline-variant/20 p-4 flex items-center gap-4 shadow-2xl md:left-auto md:right-6 md:w-96"
    >
      {/* Elemento audio real en el DOM */}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration) setProgress((el.currentTime / el.duration) * 100);
        }}
        onEnded={() => setIsPlaying(false)}
        onError={(e) => console.error("Audio error:", e.currentTarget.error)}
      />

      <div className="w-12 h-12 bg-surface-container-highest flex-shrink-0 overflow-hidden">
        {activeSession.imageUrl ? (
          <img src={activeSession.imageUrl} className="w-full h-full object-cover" alt="" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-primary/10">
            <Brain className="text-primary" size={20} />
          </div>
        )}
      </div>
      
      <div className="flex-1 min-w-0">
        <h4 className="text-xs font-bold truncate">{activeSession.title}</h4>
        <div className="w-full bg-surface-container-highest h-1 mt-2">
          <div className="bg-primary h-full transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button onClick={() => setIsPlaying(!isPlaying)} className="text-primary cursor-pointer">
          {isPlaying ? <Pause size={24} /> : <Play size={24} fill="currentColor" />}
        </button>
        <button onClick={() => { setActiveSession(null); setIsPlaying(false); }} className="text-on-surface-variant cursor-pointer">
          <X size={20} />
        </button>
      </div>
    </motion.div>
  );
};

const SessionCard = ({ session }: { session: Session }) => {
  const { setActiveSession, setIsPlaying } = useApp();

  return (
    <div 
      onClick={() => {
        setActiveSession(session);
        setIsPlaying(true);
      }}
      className="bg-surface-container-low p-6 space-y-4 hover:bg-surface-container-high transition-colors group cursor-pointer border-l-4 border-transparent hover:border-primary"
    >
      <div className="flex justify-between items-start">
        {session.category === 'Foco' && <Brain className="text-primary" size={32} />}
        {session.category === 'Energía' && <Zap className="text-primary" size={32} />}
        {session.category === 'Calma' && <Leaf className="text-primary" size={32} />}
        {session.category === 'Rendimiento' && <Shield className="text-primary" size={32} />}
        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
          {session.type} • {session.duration} min
          {session.isPremium && <span className="ml-2 text-primary">★ Premium</span>}
        </span>
      </div>
      <div>
        <h5 className="font-headline font-bold text-lg mb-1 group-hover:text-primary transition-colors">{session.title}</h5>
        <p className="text-on-surface-variant text-xs leading-relaxed line-clamp-2">{session.description}</p>
      </div>
    </div>
  );
};

// --- Screens ---

const HomeScreen = () => {
  const { sessions, profile, setSosOpen } = useApp();
  const featured = sessions[0];

  return (
    <div className="space-y-16">
      <section className="flex flex-col items-center text-center space-y-8">
        <div className="space-y-2">
          <span className="font-label text-primary text-xs tracking-[0.3em] uppercase opacity-80">
            Estado Actual: {profile?.level || 'Enfoque'}
          </span>
          <h2 className="font-headline text-5xl md:text-7xl font-extrabold tracking-tighter">Recupera el Control</h2>
        </div>
        
        <div className="relative py-12">
          <button 
            onClick={() => setSosOpen(true)}
            className="sos-pulse power-gradient w-40 h-40 flex flex-col items-center justify-center space-y-1 group active:scale-95 transition-transform cursor-pointer"
          >
            <Activity size={48} className="text-on-primary" />
            <span className="font-headline font-extrabold text-on-primary text-2xl tracking-tighter">SOS</span>
          </button>
          <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-max">
            <p className="text-primary text-[10px] uppercase tracking-[0.2em] font-bold">Intervención Inmediata</p>
          </div>
        </div>
      </section>

      <section className="space-y-10">
        <div className="flex justify-between items-end border-b border-outline-variant/20 pb-4">
          <h3 className="font-headline text-2xl font-bold tracking-tight">Micro-Transformaciones</h3>
          <span className="text-primary text-sm font-label cursor-pointer hover:underline">Ver todas</span>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {featured && (
            <div className="md:col-span-8 bg-surface-container-low group cursor-pointer overflow-hidden relative min-h-[400px]">
              <img 
                className="absolute inset-0 w-full h-full object-cover opacity-40 group-hover:scale-105 transition-transform duration-700" 
                src={featured.imageUrl || "https://picsum.photos/seed/monolith/800/600"} 
                alt="" 
              />
              <div className="absolute inset-0 bg-gradient-to-t from-surface via-transparent to-transparent" />
              <div className="relative h-full flex flex-col justify-end p-8 space-y-4">
                <div className="flex items-center space-x-2">
                  <span className="bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary uppercase tracking-widest">Hoy</span>
                  <span className="text-on-surface-variant text-xs font-label">{featured.duration} Minutos</span>
                </div>
                <h4 className="font-headline text-3xl font-bold leading-tight max-w-md">{featured.title}</h4>
                <p className="font-body text-on-surface-variant text-sm max-w-sm line-clamp-2">{featured.description}</p>
                <div className="pt-4">
                  <Button className="border border-primary text-primary hover:bg-primary hover:text-on-primary">Iniciar Ahora</Button>
                </div>
              </div>
            </div>
          )}
          
          <div className="md:col-span-4 flex flex-col gap-6">
            {sessions.slice(1, 3).map(s => <SessionCard key={s.id} session={s} />)}
          </div>
        </div>
      </section>

      <section className="py-12 border-t border-outline-variant/10">
        <div className="max-w-2xl">
          <Quote className="text-on-surface-variant/20 mb-4" size={40} />
          <p className="font-headline text-2xl italic text-on-surface-variant leading-relaxed">
            "No es lo que te sucede, sino cómo reaccionas a ello lo que importa. El poder reside en el espacio entre el estímulo y la respuesta."
          </p>
          <p className="mt-4 font-label text-primary text-xs uppercase tracking-widest">— Epicteto</p>
        </div>
      </section>
    </div>
  );
};

const LibraryScreen = () => {
  const { sessions } = useApp();
  const [filter, setFilter] = useState('Todos');

  const filtered = filter === 'Todos' ? sessions : sessions.filter(s => s.category === filter);

  return (
    <div className="space-y-12">
      <header className="space-y-4">
        <p className="font-label text-primary text-[10px] uppercase tracking-[0.3em]">The Stoic Library</p>
        <h2 className="font-headline text-5xl font-extrabold tracking-tighter">Micro-Transformaciones</h2>
        <div className="h-1 w-12 bg-primary" />
      </header>

      <div className="flex flex-wrap gap-4 overflow-x-auto pb-2 hide-scrollbar">
        {['Todos', 'Foco', 'Energía', 'Calma', 'Rendimiento'].map(cat => (
          <button 
            key={cat}
            onClick={() => setFilter(cat)}
            className={cn(
              "px-6 py-2 text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer",
              filter === cat ? "bg-primary text-on-primary" : "bg-surface-container-low text-on-surface-variant hover:text-primary"
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map(s => <SessionCard key={s.id} session={s} />)}
      </div>
    </div>
  );
};

const DashboardScreen = () => {
  const { profile } = useApp();

  const stats = [
    { label: 'Racha Actual', value: `${profile?.streak || 0} Días`, color: 'text-primary' },
    { label: 'Mentalidad', value: `${profile?.mentalScore || 0}%`, color: 'text-on-surface' },
    { label: 'Sesiones', value: profile?.sessionsCount || 0, color: 'text-on-surface' },
    { label: 'Nivel', value: profile?.level || 'Élite', color: 'text-on-surface' },
  ];

  return (
    <div className="space-y-16">
      <header className="space-y-2">
        <span className="font-label text-primary uppercase tracking-[0.3em] text-xs font-bold">Estado Actual</span>
        <h2 className="font-headline text-5xl md:text-7xl font-extrabold tracking-tighter">
          {profile?.streak || 0} DÍAS DE <br/>
          <span className="text-primary">RESILIENCIA</span>
        </h2>
      </header>

      <section className="bg-surface-container-low p-8 border-l-4 border-primary">
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="font-label text-xs uppercase tracking-widest text-on-surface-variant">Próximo Hito</span>
            <span className="font-label text-xs font-bold text-primary">21 DÍAS</span>
          </div>
          <div className="w-full bg-surface-container-highest h-1">
            <div className="power-gradient h-full" style={{ width: '71%' }} />
          </div>
          <p className="font-body text-xs text-on-surface-variant">Estás a 6 días de alcanzar el nivel de 'Mente Forjada'.</p>
        </div>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-8 bg-surface-container-low p-8">
        {stats.map(s => (
          <div key={s.label} className="space-y-1">
            <p className="text-on-surface-variant text-[10px] uppercase tracking-widest">{s.label}</p>
            <p className={cn("font-headline text-3xl font-bold", s.color)}>{s.value}</p>
          </div>
        ))}
      </section>

      <section className="space-y-8">
        <div className="flex justify-between items-end">
          <h3 className="font-headline text-2xl font-bold tracking-tight uppercase">Insignias de Poder</h3>
          <span className="text-primary text-xs font-bold uppercase tracking-widest cursor-pointer">Ver Todas</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-outline-variant/20 border border-outline-variant/20">
          {[
            { icon: <Shield />, title: 'Voluntad Inquebrantable', desc: '10 días sin interrupciones' },
            { icon: <Brain />, title: 'Escudo Mental', desc: 'Bloqueo de distracciones' },
            { icon: <Trophy />, title: 'Crecimiento Constante', desc: '5 cursos completados' },
            { icon: <Zap />, title: 'Veterano de Sesión', desc: '50 horas de práctica' },
          ].map((b, i) => (
            <div key={i} className="bg-surface p-8 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 bg-surface-container-highest flex items-center justify-center text-primary">
                {b.icon}
              </div>
              <div className="space-y-1">
                <p className="font-label text-[10px] uppercase font-bold tracking-widest">{b.title}</p>
                <p className="text-[10px] text-on-surface-variant">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

// --- Admin Screen ---

const AdminScreen = () => {
  const { sessions } = useApp();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'Foco' | 'Energía' | 'Calma' | 'Rendimiento'>('Foco');
  const [duration, setDuration] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  const handleSubmit = async () => {
    if (!title || !audioFile || !duration) {
      setMessage('❌ Título, duración y archivo de audio son obligatorios.');
      return;
    }
    setUploading(true);
    setMessage('');
    try {
      const id = title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      const storageRef = ref(storage, `sessions/${id}.mp3`);
      await uploadBytes(storageRef, audioFile);
      const contentUrl = await getDownloadURL(storageRef);
      await setDoc(doc(db, 'sessions', id), {
        id,
        title,
        description,
        category,
        duration: Number(duration),
        isPremium,
        imageUrl,
        contentUrl,
        type: 'audio',
      });
      setMessage('✅ Audio subido correctamente.');
      setTitle(''); setDescription(''); setDuration('');
      setImageUrl(''); setAudioFile(null); setIsPremium(false);
    } catch (e) {
      console.error(e);
      setMessage('❌ Error al subir. Revisa la consola.');
    }
    setUploading(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('¿Eliminar esta sesión?')) return;
    try {
      await deleteDoc(doc(db, 'sessions', id));
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-12">
      <header className="space-y-2">
        <span className="font-label text-primary text-[10px] uppercase tracking-[0.3em]">Panel Admin</span>
        <h2 className="font-headline text-4xl font-extrabold tracking-tighter">Gestión de Audios</h2>
        <div className="h-1 w-12 bg-primary" />
      </header>

      {/* Formulario subir audio */}
      <section className="bg-surface-container-low p-8 space-y-6 border border-outline-variant/20">
        <h3 className="font-headline text-xl font-bold flex items-center gap-2">
          <Upload size={20} className="text-primary" /> Subir Nuevo Audio
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Título *</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Ej: Foco Total"
              className="w-full bg-surface-container-high border border-outline-variant/30 px-4 py-3 text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Duración (minutos) *</label>
            <input
              type="number"
              value={duration}
              onChange={e => setDuration(e.target.value)}
              placeholder="Ej: 10"
              className="w-full bg-surface-container-high border border-outline-variant/30 px-4 py-3 text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1 md:col-span-2">
            <label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Descripción</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe brevemente esta sesión..."
              rows={3}
              className="w-full bg-surface-container-high border border-outline-variant/30 px-4 py-3 text-sm text-on-surface focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Categoría</label>
            <select
              value={category}
              onChange={e => setCategory(e.target.value as any)}
              className="w-full bg-surface-container-high border border-outline-variant/30 px-4 py-3 text-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="Foco">Foco</option>
              <option value="Energía">Energía</option>
              <option value="Calma">Calma</option>
              <option value="Rendimiento">Rendimiento</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-on-surface-variant">URL de Imagen (opcional)</label>
            <input
              type="text"
              value={imageUrl}
              onChange={e => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full bg-surface-container-high border border-outline-variant/30 px-4 py-3 text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1 md:col-span-2">
            <label className="text-[10px] uppercase tracking-widest text-on-surface-variant">Archivo de Audio (.mp3) *</label>
            <input
              type="file"
              accept=".mp3,audio/mpeg"
              onChange={e => setAudioFile(e.target.files?.[0] || null)}
              className="w-full bg-surface-container-high border border-outline-variant/30 px-4 py-3 text-sm text-on-surface-variant focus:outline-none focus:border-primary file:mr-4 file:py-1 file:px-4 file:border-0 file:bg-primary file:text-on-primary file:text-xs file:font-bold file:uppercase file:cursor-pointer"
            />
            {audioFile && <p className="text-xs text-primary mt-1">✓ {audioFile.name}</p>}
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="isPremium"
              checked={isPremium}
              onChange={e => setIsPremium(e.target.checked)}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            <label htmlFor="isPremium" className="text-sm text-on-surface-variant cursor-pointer">
              Contenido Premium ★
            </label>
          </div>
        </div>

        {message && (
          <p className={cn("text-sm font-medium", message.startsWith('✅') ? 'text-green-400' : 'text-red-400')}>
            {message}
          </p>
        )}

        <Button
          onClick={handleSubmit}
          disabled={uploading}
          className="power-gradient text-on-primary py-4 px-10"
        >
          {uploading ? 'Subiendo...' : 'Subir Audio'}
        </Button>
      </section>

      {/* Lista de sesiones existentes */}
      <section className="space-y-4">
        <h3 className="font-headline text-xl font-bold">Sesiones Existentes ({sessions.length})</h3>
        <div className="space-y-2">
          {sessions.map(s => (
            <div key={s.id} className="flex items-center justify-between bg-surface-container-low p-4 border border-outline-variant/20">
              <div className="space-y-0.5">
                <p className="text-sm font-bold">{s.title}</p>
                <p className="text-[10px] text-on-surface-variant uppercase tracking-widest">
                  {s.category} • {s.duration} min {s.isPremium && '• ★ Premium'}
                </p>
              </div>
              <button
                onClick={() => handleDelete(s.id)}
                className="text-red-400 hover:text-red-300 transition-colors cursor-pointer p-2"
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

// --- Main App ---

const AppProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<Session[]>(INITIAL_SESSIONS);
  const [loading, setLoading] = useState(true);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const userDoc = doc(db, 'users', u.uid);
        try {
          const snap = await getDoc(userDoc);
          if (snap.exists()) {
            const data = snap.data();
            setProfile({
              uid: data.uid,
              displayName: data.displayName || 'Guerrero',
              photoURL: data.photoURL || '',
              streak: data.streak ?? 1,
              mentalScore: data.mentalScore ?? 50,
              sessionsCount: data.sessionsCount ?? 0,
              level: data.level || 'Iniciado',
              role: data.role ?? 'user',
            });
          } else {
            const newProfile: UserProfile = {
              uid: u.uid,
              displayName: u.displayName || 'Guerrero',
              photoURL: u.photoURL || '',
              streak: 1,
              mentalScore: 50,
              sessionsCount: 0,
              level: 'Iniciado',
              role: 'user',
            };
            await setDoc(userDoc, newProfile);
            setProfile(newProfile);
          }
        } catch (e) {
          handleFirestoreError(e, OperationType.GET, `users/${u.uid}`);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const initSessions = async () => {
      try {
        const q = query(collection(db, 'sessions'), limit(1));
        const snap = await getDocs(q);
        
        if (snap.empty) {
          for (const s of INITIAL_SESSIONS) {
            await setDoc(doc(db, 'sessions', s.id), s);
          }
        }

        const fullQuery = query(collection(db, 'sessions'), orderBy('title'), limit(20));
        const unsub = onSnapshot(fullQuery, (snapshot) => {
          if (!snapshot.empty) {
            const data = snapshot.docs.map(d => d.data() as Session);
            setSessions(data);
          }
        }, (e) => handleFirestoreError(e, OperationType.LIST, 'sessions'));
        
        return unsub;
      } catch (e) {
        handleFirestoreError(e, OperationType.LIST, 'sessions');
      }
    };

    const unsubPromise = initSessions();
    return () => {
      unsubPromise.then(unsub => unsub && unsub());
    };
  }, []);

  return (
    <AppContext.Provider value={{ 
      user, profile, sessions, loading, 
      activeSession, setActiveSession, 
      isPlaying, setIsPlaying,
      sosOpen, setSosOpen
    }}>
      {children}
    </AppContext.Provider>
  );
};

const Layout = () => {
  const { user, loading, profile, activeSession, setActiveSession, isPlaying, setIsPlaying } = useApp();
  const [activeTab, setActiveTab] = useState<'home' | 'library' | 'dashboard' | 'admin'>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!user) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-surface p-6 space-y-8">
      <div className="text-center space-y-4">
        <h1 className="font-headline text-4xl font-black tracking-widest text-primary uppercase flex items-center justify-center gap-2">
          MENTAL 
          <img 
            src="https://lh3.googleusercontent.com/aida/ADBb0ujHP_h2Pzz5ypPaH_UqUt9Zme_i-FLCstyrdn49n-slOQoa7QzYy9pF6DxBi3ZFeItWG7vhJa190ep1_qDUEd2mN9l4LV_Az5HETNl5PGBXwQbvM0oZEtMBpoi0VtmkP2FZrB1b6vjeEHSqGfsNCLCSAzxlHirMhzzf6o3YLeid4l1InC1t_2OmN2AIfKwrGI8yGoWYxgZOMbQjbopKzCn9VQH-pvwGkPstPsArdJdpUKQQzFC4JbItZfaajqAN8MhbWnxL07xwH4I" 
            alt="Logo" 
            className="w-10 h-10 rounded-full border border-primary/30 shadow-lg shadow-primary/20"
          />
          IMPARABLE
        </h1>
        <p className="text-on-surface-variant max-w-xs">Entrena tu mente para la excelencia. Inicia sesión para comenzar tu transformación.</p>
      </div>
      <Button onClick={signIn} className="power-gradient text-on-primary px-12 py-4 text-sm">
        Iniciar con Google
      </Button>
    </div>
  );

  const navItems = [
    { id: 'home', icon: <HomeIcon size={20} />, label: '🏠 Inicio' },
    { id: 'library', icon: <LibraryIcon size={20} />, label: '📚 Library' },
    { id: 'dashboard', icon: <LayoutDashboard size={20} />, label: '📊 Dashboard' },
    ...(profile?.role === 'admin' ? [{ id: 'admin', icon: <Settings size={20} />, label: '🔐 Panel Admin' }] : []),
  ];

  return (
    <div className="min-h-screen pb-32">

      {/* Drawer lateral */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            {/* Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.25 }}
              className="fixed top-0 left-0 h-full w-72 z-[70] bg-surface border-r border-outline-variant/20 flex flex-col p-6 gap-2"
            >
              {/* Usuario */}
              <div className="flex items-center gap-3 pb-6 mb-4 border-b border-outline-variant/20">
                <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-primary/50 flex-shrink-0">
                  {profile?.photoURL
                    ? <img src={profile.photoURL} alt="" className="w-full h-full object-cover" />
                    : <UserIcon className="text-primary p-2" />}
                </div>
                <div>
                  <p className="font-bold text-sm">{profile?.displayName}</p>
                  <p className="text-xs text-primary uppercase tracking-widest">{profile?.level}</p>
                </div>
              </div>

              {/* Opciones de navegación */}
              {navItems.map(item => (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id as any); setDrawerOpen(false); }}
                  className={cn(
                    "flex items-center gap-3 text-left text-sm font-semibold py-3 px-4 transition-all cursor-pointer",
                    activeTab === item.id
                      ? "text-primary bg-primary/10 border-l-2 border-primary"
                      : "text-on-surface-variant hover:text-primary hover:bg-surface-container-high"
                  )}
                >
                  {item.label}
                </button>
              ))}

              {/* Cerrar sesión */}
              <div className="mt-auto pt-4 border-t border-outline-variant/20">
                <button
                  onClick={() => { logOut(); setDrawerOpen(false); }}
                  className="flex items-center gap-3 text-left text-sm text-on-surface-variant hover:text-red-400 transition-colors cursor-pointer py-3 px-4 w-full"
                >
                  <LogOut size={16} />
                  Cerrar sesión
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="fixed top-0 left-0 w-full z-50 flex justify-between items-center px-6 h-16 bg-surface/80 backdrop-blur-md border-b border-outline-variant/10">
        <button onClick={() => setDrawerOpen(true)} className="cursor-pointer">
          <Menu className="text-primary" />
        </button>
        <div className="flex items-center gap-2">
          <h1 className="font-headline font-bold tracking-widest text-primary uppercase text-sm flex items-center gap-1">
            MENTAL 
            <img 
              src="https://lh3.googleusercontent.com/aida/ADBb0ujHP_h2Pzz5ypPaH_UqUt9Zme_i-FLCstyrdn49n-slOQoa7QzYy9pF6DxBi3ZFeItWG7vhJa190ep1_qDUEd2mN9l4LV_Az5HETNl5PGBXwQbvM0oZEtMBpoi0VtmkP2FZrB1b6vjeEHSqGfsNCLCSAzxlHirMhzzf6o3YLeid4l1InC1t_2OmN2AIfKwrGI8yGoWYxgZOMbQjbopKzCn9VQH-pvwGkPstPsArdJdpUKQQzFC4JbItZfaajqAN8MhbWnxL07xwH4I" 
              alt="Logo" 
              className="w-6 h-6 rounded-full border border-primary/30"
            />
            IMPARABLE
          </h1>
          {activeSession && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-3 ml-4 border-l border-outline-variant/20 pl-4"
            >
              <button 
                onClick={() => setIsPlaying(!isPlaying)} 
                className="text-primary hover:scale-110 transition-transform cursor-pointer"
              >
                {isPlaying ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
              </button>
              <button 
                onClick={() => { setActiveSession(null); setIsPlaying(false); }}
                className="text-on-surface-variant hover:text-red-400 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </motion.div>
          )}
        </div>
        <div className="flex items-center gap-4">
          <Bell size={20} className="text-on-surface-variant" />
          <div onClick={() => setDrawerOpen(true)} className="w-8 h-8 rounded-full border border-primary/50 overflow-hidden cursor-pointer">
            {profile?.photoURL ? <img src={profile.photoURL} alt="" /> : <UserIcon className="text-primary p-1" />}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="pt-24 px-6 max-w-5xl mx-auto min-h-[60vh]">
        <div className="transition-all duration-300">
          {activeTab === 'home' && <HomeScreen />}
          {activeTab === 'library' && <LibraryScreen />}
          {activeTab === 'dashboard' && <DashboardScreen />}
          {activeTab === 'admin' && profile?.role === 'admin' && <AdminScreen />}
        </div>
      </main>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 left-0 w-full flex justify-around items-center h-20 bg-surface border-t border-outline-variant/10 z-50">
        {[
          { id: 'home', icon: <HomeIcon />, label: 'Home' },
          { id: 'library', icon: <LibraryIcon />, label: 'Library' },
          { id: 'dashboard', icon: <LayoutDashboard />, label: 'Dashboard' },
        ].map(tab => (
          <button 
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              "flex flex-col items-center justify-center transition-all cursor-pointer",
              activeTab === tab.id ? "text-primary font-bold" : "text-on-surface-variant opacity-50"
            )}
          >
            {tab.icon}
            <span className="text-[10px] uppercase tracking-widest mt-1">{tab.label}</span>
          </button>
        ))}
      </nav>

      <AudioPlayer />
      <SOSModal />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <Layout />
    </AppProvider>
  );
}
