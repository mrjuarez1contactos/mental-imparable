export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  streak: number;
  mentalScore: number;
  sessionsCount: number;
  level: string;
  lastActive?: any;
  role?: 'user' | 'admin';
}

export interface Session {
  id: string;
  title: string;
  description?: string;
  category: 'Foco' | 'Energía' | 'Calma' | 'Rendimiento' | 'Autoestima' | 'Ansiedad' | 'Abundancia' | 'Sueño';
  duration: number;
  type: 'audio' | 'reading';
  contentUrl?: string;
  imageUrl?: string;
  isPremium?: boolean;
}

export interface UserProgress {
  userId: string;
  sessionId: string;
  completedAt: any;
}
