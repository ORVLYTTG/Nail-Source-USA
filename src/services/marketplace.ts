import { supabase } from '../lib/supabase';
import db from '../db/mockDb';
import { ProfessionalProfile, Salon, Supplier, Booking, Review, AttentionItem, Service, PortfolioItem } from '../db/types';

export const marketplaceService = {
  // Professionals
  async getProfessionals(): Promise<ProfessionalProfile[]> {
    const { data, error } = await supabase.from('professional_profiles').select('*');
    if (error || !data || data.length === 0) {
      return db.getProfiles(); // Local fallback
    }
    return data.map(p => ({
      id: p.id,
      userId: p.user_id,
      name: p.name,
      username: p.username,
      bio: p.bio,
      avatar: p.avatar,
      rating: Number(p.rating),
      reviewCount: p.review_count,
      workplaceType: p.workplace_type,
      location: { address: p.address, latitude: p.latitude, longitude: p.longitude, isPrivate: p.is_private },
      languages: p.languages || [],
      experienceYears: p.experience_years,
      certifications: p.certifications || [],
      policies: p.policies,
      salonId: p.salon_id
    }));
  },

  // Salons
  async getSalons(): Promise<Salon[]> {
    const { data, error } = await supabase.from('salons').select('*');
    if (error || !data || data.length === 0) {
      return db.getSalons();
    }
    return data.map(s => ({
      id: s.id,
      ownerId: s.owner_id,
      name: s.name,
      coverPhoto: s.cover_photo,
      logo: s.logo,
      address: s.address,
      latitude: s.latitude,
      longitude: s.longitude,
      hours: s.hours,
      phone: s.phone,
      website: s.website,
      amenities: s.amenities || [],
      policies: s.policies,
      rating: Number(s.rating),
      reviewCount: s.review_count,
      isClaimed: s.is_claimed
    }));
  },

  // Suppliers
  async getSuppliers(): Promise<Supplier[]> {
    const { data, error } = await supabase.from('suppliers').select('*');
    if (error || !data || data.length === 0) {
      return db.getSuppliers();
    }
    return data.map(s => ({
      id: s.id,
      name: s.name,
      address: s.address,
      latitude: s.latitude,
      longitude: s.longitude,
      hours: s.hours,
      phone: s.phone,
      website: s.website,
      isProfessionalOnly: s.is_professional_only,
      categories: s.categories || [],
      brands: s.brands || [],
      photos: s.photos || []
    }));
  },

  // Bookings
  async getBookings(userId: string, isProfessional = false): Promise<Booking[]> {
    let query = supabase.from('bookings').select('*');
    if (isProfessional) {
      // Find professional ID for this user first
      const { data: prof } = await supabase.from('professional_profiles').select('id').eq('user_id', userId).single();
      if (prof) {
        query = query.eq('professional_id', prof.id);
      }
    } else {
      query = query.eq('customer_id', userId);
    }

    const { data, error } = await query;
    if (error || !data || data.length === 0) {
      return db.getBookings().filter(b => isProfessional ? b.professionalId === userId : b.customerId === userId);
    }
    return data.map(b => ({
      id: b.id,
      customerId: b.customer_id,
      customerName: b.customer_name || 'Customer',
      professionalId: b.professional_id,
      professionalName: b.professional_name || 'Nail Tech',
      salonId: b.salon_id,
      serviceId: b.service_id,
      serviceName: b.service_name || 'Nail Service',
      date: b.date,
      startTime: b.start_time,
      durationMinutes: b.duration_minutes,
      price: Number(b.price),
      deposit: Number(b.deposit),
      bookingFee: Number(b.booking_fee),
      serviceFee: Number(b.service_fee),
      total: Number(b.total),
      paymentStatus: b.payment_status,
      bookingStatus: b.booking_status,
      notes: b.notes,
      bookingSource: b.booking_source,
      checkedInTimestamp: b.checked_in_timestamp,
      createdTimestamp: b.created_at
    }));
  },

  // Bookings creation through secure calculation constraints (Simulates server-side/RPC endpoint check)
  async createBooking(bookingData: Omit<Booking, 'id' | 'createdTimestamp' | 'bookingFee' | 'serviceFee' | 'total'>): Promise<Booking> {
    // 1. Load authoritative pricing parameters
    const { data: service } = await supabase.from('services').select('*').eq('id', bookingData.serviceId).single();
    const servicePrice = service ? Number(service.price) : bookingData.price;

    // 2. Load applicable fee rules
    const { data: rules } = await supabase.from('marketplace_fee_rules').select('*').eq('booking_source', bookingData.bookingSource).eq('active', true);
    const rule = rules && rules.length > 0 ? rules[0] : { booking_fee_flat: 2.50, service_fee_percent: 10.00 };

    const bookingFee = Number(rule.booking_fee_flat);
    const serviceFee = (servicePrice * Number(rule.service_fee_percent)) / 100;
    const total = servicePrice + bookingFee;

    const newBooking = {
      customer_id: bookingData.customerId,
      professional_id: bookingData.professionalId,
      salon_id: bookingData.salonId,
      service_id: bookingData.serviceId,
      date: bookingData.date,
      start_time: bookingData.startTime,
      duration_minutes: bookingData.durationMinutes,
      price: servicePrice,
      deposit: bookingData.deposit,
      booking_fee: bookingFee,
      service_fee: serviceFee,
      total,
      payment_status: bookingData.paymentStatus,
      booking_status: bookingData.bookingStatus,
      notes: bookingData.notes,
      booking_source: bookingData.bookingSource
    };

    const { data, error } = await supabase.from('bookings').insert(newBooking).select().single();
    if (error || !data) {
      console.warn("Supabase booking creation failed, updating local simulation:", error);
      return db.createBooking(bookingData);
    }

    return {
      id: data.id,
      customerId: data.customer_id,
      customerName: bookingData.customerName,
      professionalId: data.professional_id,
      professionalName: bookingData.professionalName,
      salonId: data.salon_id,
      serviceId: data.service_id,
      serviceName: bookingData.serviceName,
      date: data.date,
      startTime: data.start_time,
      durationMinutes: data.duration_minutes,
      price: Number(data.price),
      deposit: Number(data.deposit),
      bookingFee: Number(data.booking_fee),
      serviceFee: Number(data.service_fee),
      total: Number(data.total),
      paymentStatus: data.payment_status as any,
      bookingStatus: data.booking_status as any,
      notes: data.notes,
      bookingSource: data.booking_source as any,
      createdTimestamp: data.created_at
    };
  },

  // Attention Items
  async getAttentionItems(userId: string): Promise<AttentionItem[]> {
    const { data, error } = await supabase.from('attention_items').select('*').eq('user_id', userId).eq('status', 'OPEN');
    if (error || !data || data.length === 0) {
      return db.getAttention().filter(item => item.status === 'OPEN');
    }
    return data.map(item => ({
      id: item.id,
      type: item.type,
      priority: item.priority,
      title: item.title,
      description: item.description,
      entityId: item.entity_id,
      entityType: item.entity_type,
      recommendedAction: item.recommended_action,
      status: item.status,
      createdTimestamp: item.created_at
    }));
  }
};
