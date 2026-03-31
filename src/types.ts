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
  category: 'Foco' | 'Energía' | 'Calma' | 'Rendimiento';
  duration: number;
  type: 'audio' | 'reading';
  contentUrl?: string;
  imageUrl?: string;
}

export interface UserProgress {
  userId: string;
  sessionId: string;
  completedAt: any;
}
