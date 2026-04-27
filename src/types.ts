export type UserRole = 'global_admin' | 'tribe_admin' | 'clan_admin' | 'branch_admin' | 'family_admin' | 'user' | 'admin';

export interface FamilyTreeModel {
  id?: string;
  name: string;
  description?: string;
  createdBy: string;
  createdAt: any;
  updatedAt?: any;
  parentId?: string;
}

export interface ManagedEntity {
  id: string;
  type: 'tribe' | 'clan' | 'branch' | 'family';
  name: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  role: UserRole;
  managedEntityId?: string; // Legacy: ID of the tribe/clan/branch/family this user manages
  managedEntityType?: 'tribe' | 'clan' | 'branch' | 'family'; // Legacy
  managedEntities?: ManagedEntity[]; // New: Multiple permissions
  isBlocked?: boolean;
  selectedTreeIds?: string[]; // Trees the user has "checked" or favorited
  createdAt: any;
  phone?: string;
  whatsapp?: string;
}

export interface Tribe {
  id?: string;
  name: string;
  number?: string;
  overview?: string;
  sheikhs?: string[]; // Names of sheikhs
  status: 'pending' | 'approved' | 'rejected';
  submittedBy: string;
  createdAt: any;
  // Admin request info if pending
  adminName?: string;
  adminPhone?: string;
  adminWhatsApp?: string;
  adminEmail?: string;
  lineage?: string[]; // Ancestors between this and parent
}

export interface Clan {
  id?: string;
  tribeId: string;
  name: string;
  commonName?: string; // اسم العشيرة المتعارف عليها
  ancestorName?: string; // اسم جد العشيرة المنتسبة لها
  ancestorId?: string; // ID of the individual ancestor
  sheikhName?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedBy: string;
  createdAt: any;
  lineage?: string[]; // Ancestors between this and tribe
}

export interface Branch {
  id?: string;
  tribeId: string; // denormalized
  clanId: string;
  name: string;
  leaderName?: string; // مسؤول الفخذ
  status: 'pending' | 'approved' | 'rejected';
  submittedBy: string;
  createdAt: any;
  lineage?: string[]; // Ancestors between this and clan
}

export interface Family {
  id?: string;
  tribeId: string; // denormalized
  clanId: string; // denormalized
  branchId: string;
  name: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedBy: string;
  createdAt: any;
  lineage?: string[]; // Ancestors between this and branch
}

export type EducationLevel = 
  | 'طبيب' 
  | 'مهندس' 
  | 'جامعي' 
  | 'معهد' 
  | 'ثانوي' 
  | 'إعدادي' 
  | 'ابتدائي' 
  | 'أمي'
  | '';

export type Designation = 'tribe_head' | 'clan_head' | 'branch_head' | 'family_head' | 'none';

export interface Individual {
  id?: string;
  fullName: string;
  gender: 'male' | 'female';
  dateOfBirth?: string;
  placeOfBirth?: string;
  residence?: string;
  photo?: string;
  photos?: string[]; // Multiple photos
  bio?: string;
  profession?: string;
  educationLevel?: EducationLevel;
  designation?: Designation;
  
  // Hierarchy
  tribeId: string;
  clanId: string;
  branchId: string;
  familyId: string;
  treeId?: string; // For backward compatibility
  
  // Lineage
  fatherId?: string;
  fatherName?: string; // For manual entry if not registered
  motherId?: string;
  spouseId?: string;
  grandfather1?: string; // Auto-filled from father
  grandfather2?: string; // Auto-filled from father
  
  status: 'pending' | 'approved' | 'rejected';
  isDeleted?: boolean;
  submittedBy: string;
  whatsapp?: string;
  createdAt: any;
  updatedAt?: any;
  notes?: string;
  dateOfDeath?: string;
}

export interface Comment {
  id?: string;
  individualId: string;
  authorUid: string;
  authorName: string;
  text: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: any;
}
