import { User, ProfessionalProfile, Service, PortfolioItem, Salon, Supplier, Booking, Review, AttentionItem, FeeRule } from './types';

// Real-looking mock data
export const INITIAL_USERS: User[] = [
  {
    id: 'u1',
    name: 'Sarah Miller',
    email: 'sarah@example.com',
    roles: ['CUSTOMER'],
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
    nailPassport: {
      preferredShape: 'Almond',
      preferredLength: 'Medium',
      favoriteColors: ['Nude', 'Emerald Green', 'Glazed Donut'],
      favoriteStyles: ['Chrome', 'Minimalist French']
    }
  },
  {
    id: 'u2',
    name: 'Jasmine Lee',
    email: 'jasmine.nails@example.com',
    roles: ['INDEPENDENT_NAIL_TECH'],
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
  },
  {
    id: 'u3',
    name: 'Elena Rostova',
    email: 'elena@luxenails.com',
    roles: ['SALON_OWNER', 'INDEPENDENT_NAIL_TECH'],
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150'
  },
  {
    id: 'u4',
    name: 'Marcus Chen',
    email: 'marcus@nailsource.com',
    roles: ['SUPPLIER'],
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'
  },
  {
    id: 'u5',
    name: 'Alice Cooper',
    email: 'alice@example.com',
    roles: ['CUSTOMER', 'ADMIN'],
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150'
  }
];

export const INITIAL_PROFILES: ProfessionalProfile[] = [
  {
    id: 'p1',
    userId: 'u2',
    name: 'Jasmine Lee',
    username: 'jasmine_nailart',
    bio: 'Specializing in Japanese Gel art, structured manicures, and custom hand-painted extensions. 8+ years experience.',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    rating: 4.95,
    reviewCount: 48,
    workplaceType: 'PRIVATE_STUDIO',
    location: {
      address: 'Creative Suites, Room 304, Downtown Boston, MA',
      latitude: 42.3584,
      longitude: -71.0598,
      isPrivate: false
    },
    languages: ['English', 'Korean'],
    experienceYears: 8,
    certifications: ['Licensed Cosmetologist MA', 'Kokoist Certified Artist'],
    policies: 'Please arrive on time. Cancellations under 24 hours will be charged 50% of service fee. No guests/kids allowed.'
  },
  {
    id: 'p2',
    userId: 'u3',
    name: 'Elena Rostova',
    username: 'elena_luxe_nails',
    bio: 'Founder of Luxe Nail Lounge. Expert in Russian manicure techniques and hard gel overlays.',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
    rating: 4.88,
    reviewCount: 112,
    workplaceType: 'SALON',
    salonId: 's1',
    location: {
      address: '102 Newbury St, Boston, MA',
      latitude: 42.3501,
      longitude: -71.0772,
      isPrivate: false
    },
    languages: ['English', 'Russian'],
    experienceYears: 12,
    certifications: ['Master Russian Manicure Academy', 'Nail Structure & Safety Cert'],
    policies: 'Walk-ins welcome, but bookings prioritized. 15 minute grace period.'
  }
];

export const INITIAL_SERVICES: Service[] = [
  { id: 'srv1', name: 'Structured Gel Manicure', category: 'Gel', description: 'Strengthening overlay using high-quality Japanese builder gel + solid color.', price: 85, durationMinutes: 75 },
  { id: 'srv2', name: 'Gel-X Full Set (Medium)', category: 'Gel', description: 'Full coverage soft gel extensions including custom shaping and basic design.', price: 110, durationMinutes: 90 },
  { id: 'srv3', name: 'Custom Handpainted Nail Art (Tier 2)', category: 'Nail Art', description: 'Intricate designs, abstract, chrome, or 3D elements on all 10 fingers.', price: 45, durationMinutes: 30 },
  { id: 'srv4', name: 'Russian Manicure (Naked)', category: 'Manicure', description: 'Deep cuticle cleaning using dynamic e-file techniques. Clear strengthening top coat only.', price: 70, durationMinutes: 60 },
  { id: 'srv5', name: 'Luxury Spa Pedicure', category: 'Pedicure', description: 'Soak, scrub, massage, detail cuticle care, finished with high-shine gel color.', price: 90, durationMinutes: 60 }
];

// Mapping of professionals/salons to services (will map dynamically in UI or mock functions)

export const INITIAL_PORTFOLIO: PortfolioItem[] = [
  {
    id: 'port1',
    professionalId: 'p1',
    imageUrl: 'https://images.unsplash.com/photo-1604654894610-df63bc536371?w=400',
    title: 'Emerald Aura Quartz Art',
    serviceId: 'srv3',
    tags: ['Aura Nails', 'Gel-X', 'Chrome'],
    likes: 124
  },
  {
    id: 'port2',
    professionalId: 'p1',
    imageUrl: 'https://images.unsplash.com/photo-1610992015732-2449b76344bc?w=400',
    title: 'Minimalist French Outline',
    serviceId: 'srv1',
    tags: ['Minimalist', 'French Tip', 'Nude'],
    likes: 89
  },
  {
    id: 'port3',
    professionalId: 'p2',
    imageUrl: 'https://images.unsplash.com/photo-1519014816548-bf5fe059798b?w=400',
    title: 'Glossy Glazed Russian Set',
    serviceId: 'srv4',
    tags: ['Russian Manicure', 'Glazed', 'Natural Shape'],
    likes: 215
  }
];

export const INITIAL_SALONS: Salon[] = [
  {
    id: 's1',
    ownerId: 'u3',
    name: 'Luxe Nail Lounge',
    coverPhoto: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=600',
    logo: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=100',
    address: '102 Newbury St, Boston, MA',
    latitude: 42.3501,
    longitude: -71.0772,
    hours: 'Mon - Sat: 9:00 AM - 7:00 PM, Sun: 10:00 AM - 5:00 PM',
    phone: '(617) 555-0192',
    website: 'www.luxenaillounge.com',
    amenities: ['Complimentary Wine/Tea', 'USB Charger Ports', 'Free Wi-Fi', 'Luxury Pedicure Chairs'],
    policies: 'Please cancel at least 12 hours in advance. Tech assignments are subject to shift changes.',
    rating: 4.88,
    reviewCount: 112,
    isClaimed: true
  }
];

export const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 'sup1',
    name: 'Boston Nail Source USA & Beauty Depot',
    address: '425 Washington St, Boston, MA',
    latitude: 42.3558,
    longitude: -71.0606,
    hours: 'Mon - Fri: 8:00 AM - 6:00 PM, Sat: 9:00 AM - 4:00 PM',
    phone: '(617) 555-0881',
    website: 'www.nailsourceusa-boston.com',
    isProfessionalOnly: true,
    categories: ['Gels', 'Acrylic Powder', 'E-Files & Drill Bits', 'Disinfectants & Sanitation', 'Nail Tips & Extensions'],
    brands: ['Kokoist', 'Apres Gel-X', 'OPI', 'Young Nails', 'Presto Gel', 'Kiara Sky'],
    photos: [
      'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=400',
      'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=400'
    ]
  }
];

export const INITIAL_BOOKINGS: Booking[] = [
  {
    id: 'b1',
    customerId: 'u1',
    customerName: 'Sarah Miller',
    professionalId: 'p1',
    professionalName: 'Jasmine Lee',
    serviceId: 'srv1',
    serviceName: 'Structured Gel Manicure',
    date: '2026-08-09',
    startTime: '10:00',
    durationMinutes: 75,
    price: 85,
    deposit: 20,
    bookingFee: 2.50,
    serviceFee: 5.00,
    total: 87.50,
    paymentStatus: 'DEPOSIT_PAID',
    bookingStatus: 'COMPLETED',
    notes: 'Please add minimal chrome highlight if time permits.',
    bookingSource: 'MARKETPLACE_ACQUIRED_BOOKING',
    createdTimestamp: '2026-08-08T10:00:00Z'
  },
  {
    id: 'b2',
    customerId: 'u5',
    customerName: 'Alice Cooper',
    professionalId: 'p2',
    professionalName: 'Elena Rostova',
    salonId: 's1',
    serviceId: 'srv5',
    serviceName: 'Luxury Spa Pedicure',
    date: '2026-08-08',
    startTime: '14:30',
    durationMinutes: 60,
    price: 90,
    deposit: 0,
    bookingFee: 1.50,
    serviceFee: 4.50,
    total: 91.50,
    paymentStatus: 'UNPAID',
    bookingStatus: 'PENDING',
    bookingSource: 'DIRECT_PROFESSIONAL_BOOKING',
    createdTimestamp: '2026-08-08T11:30:00Z'
  },
  {
    id: 'b3',
    customerId: 'u1',
    customerName: 'Sarah Miller',
    professionalId: 'p2',
    professionalName: 'Elena Rostova',
    salonId: 's1',
    serviceId: 'srv5',
    serviceName: 'Luxury Spa Pedicure',
    date: '2026-08-04',
    startTime: '14:30',
    durationMinutes: 60,
    price: 90,
    deposit: 20,
    bookingFee: 2.50,
    serviceFee: 9,
    total: 92.50,
    paymentStatus: 'PAID',
    bookingStatus: 'COMPLETED',
    bookingSource: 'MARKETPLACE_ACQUIRED_BOOKING',
    createdTimestamp: '2026-08-03T11:30:00Z'
  }
];

export const INITIAL_ATTENTION: AttentionItem[] = [
  {
    id: 'att1',
    type: 'CONFIRMATION_REQUIRED',
    priority: 'URGENT',
    title: 'Booking Request',
    description: 'Alice Cooper requested Luxury Spa Pedicure today at 2:30 PM with Elena Rostova.',
    entityId: 'b2',
    entityType: 'booking',
    recommendedAction: 'Confirm appointment',
    status: 'OPEN',
    createdTimestamp: '2026-08-08T11:30:00Z'
  },
  {
    id: 'att2',
    type: 'PROFILE_INCOMPLETE',
    priority: 'IMPORTANT',
    title: 'Payout Setup Missing',
    description: 'Add your bank details or Stripe profile to receive instant payouts.',
    recommendedAction: 'Set up payouts',
    status: 'OPEN',
    createdTimestamp: '2026-08-08T09:00:00Z'
  }
];

export const INITIAL_FEE_RULES: FeeRule[] = [
  { id: 'fr1', name: 'Marketplace Acquired Booking Fee', bookingSource: 'MARKETPLACE_ACQUIRED_BOOKING', bookingFeeFlat: 2.50, serviceFeePercent: 10.00 },
  { id: 'fr2', name: 'Direct Professional Booking Fee', bookingSource: 'DIRECT_PROFESSIONAL_BOOKING', bookingFeeFlat: 1.00, serviceFeePercent: 3.00 }
];

export const INITIAL_REVIEWS: Review[] = [
  {
    id: 'rev1',
    bookingId: 'b1',
    customerId: 'u1',
    customerName: 'Sarah Miller',
    rating: 5,
    shopRating: 5,
    professionalRating: 5,
    text: 'Jasmine is the absolute best! My extensions last 5+ weeks without lifting. Dynamic shapes and colors!',
    photos: ['https://images.unsplash.com/photo-1604654894610-df63bc536371?w=100'],
    createdTimestamp: '2026-08-01T15:00:00Z',
    verified: true
  }
];
