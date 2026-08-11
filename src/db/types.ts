export interface User {
  id: string;
  name: string;
  email: string;
  roles: ('CUSTOMER' | 'INDEPENDENT_NAIL_TECH' | 'SALON_OWNER' | 'SALON_STAFF' | 'SUPPLIER' | 'ADMIN')[];
  avatar?: string;
  location?: { latitude: number; longitude: number; address: string };
  nailPassport?: {
    preferredShape: string;
    preferredLength: string;
    favoriteColors: string[];
    favoriteStyles: string[];
  };
}

export interface ProfessionalProfile {
  id: string;
  userId: string;
  name: string;
  username: string;
  bio: string;
  avatar: string;
  rating: number;
  reviewCount: number;
  workplaceType: 'SALON' | 'SALON_SUITE' | 'BOOTH_RENTER' | 'PRIVATE_STUDIO' | 'MOBILE_TRAVEL' | 'OTHER';
  serviceRadiusMiles?: number;
  location: { address: string; latitude: number; longitude: number; isPrivate: boolean };
  languages: string[];
  experienceYears: number;
  certifications: string[];
  policies: string;
  salonId?: string; // If working at a salon
}

export interface Service {
  id: string;
  name: string;
  category: 'Gel' | 'Acrylic' | 'Nail Art' | 'Pedicure' | 'Manicure' | 'Removal' | 'Other';
  description: string;
  price: number;
  durationMinutes: number;
}

export interface PortfolioItem {
  id: string;
  professionalId: string;
  imageUrl: string;
  title: string;
  serviceId?: string;
  tags: string[];
  likes: number;
}

export interface Salon {
  id: string;
  ownerId: string;
  name: string;
  coverPhoto: string;
  logo: string;
  address: string;
  latitude: number;
  longitude: number;
  hours: string;
  phone: string;
  website: string;
  amenities: string[];
  policies: string;
  rating: number;
  reviewCount: number;
  isClaimed: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  hours: string;
  phone: string;
  website: string;
  isProfessionalOnly: boolean;
  categories: string[];
  brands: string[];
  photos: string[];
}

export interface Booking {
  id: string;
  customerId: string;
  customerName: string;
  professionalId: string;
  professionalName: string;
  salonId?: string;
  serviceId: string;
  serviceName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  durationMinutes: number;
  price: number;
  deposit: number;
  bookingFee: number;
  serviceFee: number;
  total: number;
  paymentStatus: 'UNPAID' | 'DEPOSIT_PAID' | 'PAID' | 'REFUNDED';
  bookingStatus: 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  notes?: string;
  bookingSource: 'MARKETPLACE_ACQUIRED_BOOKING' | 'DIRECT_PROFESSIONAL_BOOKING';
  createdTimestamp: string;
  checkedInTimestamp?: string;
}

export interface Review {
  id: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  rating: number;
  shopRating: number;
  professionalRating?: number;
  salonRating?: number;
  text: string;
  photos: string[];
  createdTimestamp: string;
  verified: boolean;
}

export interface AttentionItem {
  id: string;
  type: 'CONFIRMATION_REQUIRED' | 'TECH_RUNNING_BEHIND' | 'LOW_INVENTORY' | 'PROFILE_INCOMPLETE' | 'UNCLAIMED_PAYOUT' | 'WALKIN_WAITING';
  priority: 'URGENT' | 'IMPORTANT' | 'FYI';
  title: string;
  description: string;
  entityId?: string;
  entityType?: 'booking' | 'user' | 'salon';
  recommendedAction: string;
  status: 'OPEN' | 'RESOLVED';
  createdTimestamp: string;
}

export interface FeeRule {
  id: string;
  name: string;
  bookingSource: 'MARKETPLACE_ACQUIRED_BOOKING' | 'DIRECT_PROFESSIONAL_BOOKING';
  bookingFeeFlat: number; // customer pays
  serviceFeePercent: number; // tech pays from total
}
