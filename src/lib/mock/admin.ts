// Mock data for admin panel - STUB FILE
// This is a placeholder to prevent build errors

interface CategoryStats { name: string; share: number }
interface VideoStats { id: string; views: number; category: string; caption: string; creator: string }

export interface MockApiKey { 
  id: string; 
  name: string; 
  key: string; 
  prefix: string; 
  created: string; 
  lastUsed: string 
}

export interface MockAuditLog {
  id: string;
  time: string;
  admin: string;
  action: string;
  target: string;
  details: string;
  ip: string;
}

export interface MockBrand {
  id: string;
  name: string;
  handle: string;
  website: string;
  products: number;
  status: 'active' | 'pending' | 'suspended';
  joined: string;
  createdAt: string;
}

export interface MockCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  videos: number;
  count: number;
  status: 'active' | 'hidden';
}

export interface MockCreator {
  id: string;
  name: string;
  handle: string;
  username: string;
  followers: string;
  verified: boolean;
  videos: number;
  status: 'active' | 'review' | 'suspended';
  joined: string;
}

export interface MockFeatureFlag {
  id: string;
  name: string;
  description: string;
  rollout: number;
  enabled: boolean;
  environment: string;
}

export interface MockVideo {
  id: string;
  title: string;
  caption: string;
  creator: string;
  views: number;
  likes: number;
  status: 'published' | 'draft' | 'rejected' | 'flagged' | 'removed';
  flagReason?: string;
  reportCount?: number;
  uploaded: string;
}

export interface MockNotification {
  id: string;
  title: string;
  body: string;
  segment: string;
  sent: string;
  opens: number;
  type: string;
  message: string;
  read: boolean;
  timestamp: string;
}

export interface MockReport {
  id: string;
  reporter: string;
  reason: string;
  status: 'pending' | 'open' | 'resolved' | 'dismissed';
  reportedAt: string;
  date: string;
  target: string;
  targetType: string;
}

export interface MockTicket {
  id: string;
  subject: string;
  user: string;
  message: string;
  status: 'open' | 'closed';
  priority: string;
  date: string;
  createdAt: string;
}

export interface MockUser {
  id: string;
  name: string;
  handle: string;
  email: string;
  role: 'admin' | 'creator' | 'user';
  status: 'active' | 'suspended';
  joined: string;
}

export const apiKeys: MockApiKey[] = [];
export const auditLogs: MockAuditLog[] = [];
export const brands: MockBrand[] = [];
export const categories: MockCategory[] = [];
export const creators: MockCreator[] = [];
export const featureFlags: MockFeatureFlag[] = [];
export const videos: MockVideo[] = [];
export const notifications: MockNotification[] = [];
export const reports: MockReport[] = [];
export const tickets: MockTicket[] = [];
export const users: MockUser[] = [];
export const dailyActiveUsers: number[] = [];
export const topCategories: CategoryStats[] = [];
export const topVideos: VideoStats[] = [];
export const weeklyUploads: number[] = [];
export const recentActivity: any[] = [];
export const loginHistory: any[] = [];

export function getAdminStats() {
  return {
    totalUsers: 0,
    totalVideos: 0,
    totalReports: 0,
  };
}

export function getAuditLogs() {
  return [];
}
