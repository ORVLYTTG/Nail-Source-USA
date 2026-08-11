import { isLocalDemoMode, supabase } from '../lib/supabase';
import db from '../db/mockDb';
import { ProfessionalProfile, Salon, Supplier, Booking, AttentionItem } from '../db/types';
import { bookingApiContext, invokeBookingApi } from './bookingApi';

const backendError = (operation: string, cause?: unknown) => {
  const detail = cause instanceof Error ? cause.message : String(cause || 'unknown error');
  return new Error(`${operation} failed: ${detail}`);
};

export const marketplaceService = {
  // Professionals
  async getProfessionals(): Promise<ProfessionalProfile[]> {
    if (isLocalDemoMode) return db.getProfiles();
    const { data, error } = await supabase.from('professional_profiles').select('*');
    if (error) {
      if (isLocalDemoMode) return db.getProfiles();
      throw backendError('Loading professionals', error);
    }
    if (!data) return [];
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
    if (isLocalDemoMode) return db.getSalons();
    const { data, error } = await supabase.from('salons').select('*');
    if (error) {
      if (isLocalDemoMode) return db.getSalons();
      throw backendError('Loading salons', error);
    }
    if (!data) return [];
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
    if (isLocalDemoMode) return db.getSuppliers();
    const { data, error } = await supabase.from('suppliers').select('*');
    if (error) {
      if (isLocalDemoMode) return db.getSuppliers();
      throw backendError('Loading suppliers', error);
    }
    if (!data) return [];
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
    if (isLocalDemoMode) {
      if (!isProfessional) return db.getBookings().filter(booking => booking.customerId === userId);
      const profile = db.getProfiles().find(candidate => candidate.userId === userId);
      return profile ? db.getBookings().filter(booking => booking.professionalId === profile.id) : [];
    }
    let query = supabase.from('bookings').select('*');
    if (isProfessional) {
      // Find professional ID for this user first
      const { data: prof } = await supabase.from('professional_profiles').select('id').eq('user_id', userId).single();
      if (!prof) {
        if (isLocalDemoMode) {
          const profile = db.getProfiles().find(candidate => candidate.userId === userId);
          return profile ? db.getBookings().filter(booking => booking.professionalId === profile.id) : [];
        }
        return [];
      }
      query = query.eq('professional_id', prof.id);
    } else {
      query = query.eq('customer_id', userId);
    }

    const { data, error } = await query;
    if (error) {
      if (isLocalDemoMode) {
        if (!isProfessional) return db.getBookings().filter(booking => booking.customerId === userId);
        const profile = db.getProfiles().find(candidate => candidate.userId === userId);
        return profile ? db.getBookings().filter(booking => booking.professionalId === profile.id) : [];
      }
      throw backendError('Loading bookings', error);
    }
    if (!data) return [];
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

  // Local demo writes are isolated here. Live writes require the private server adapter.
  async createBooking(bookingData: Omit<Booking, 'id' | 'createdTimestamp' | 'bookingFee' | 'serviceFee' | 'total'>): Promise<Booking> {
    if (isLocalDemoMode) return db.createBooking(bookingData);
    const context = bookingApiContext(bookingData.salonId);
    const startsAt = new Date(`${bookingData.date}T${bookingData.startTime}:00`).toISOString();
    const hold = await invokeBookingApi<{ hold_id: string }>('createHold', {
      ...context,
      staffRef: bookingData.professionalId,
      serviceRef: bookingData.serviceId,
      startsAt
    }, true);
    try {
      const created = await invokeBookingApi<{
        booking_id: string;
        starts_at: string;
        ends_at: string;
        price_cents: number;
        currency: string;
        status: string;
      }>('createBooking', { businessRef: context.businessRef, holdRef: hold.hold_id }, true);
      return {
        ...bookingData,
        id: created.booking_id,
        createdTimestamp: new Date().toISOString(),
        bookingFee: 2.5,
        serviceFee: created.price_cents / 100,
        total: created.price_cents / 100 + 2.5,
        price: created.price_cents / 100,
        bookingStatus: created.status === 'confirmed' ? 'CONFIRMED' : 'PENDING'
      };
    } catch (error) {
      await invokeBookingApi('releaseHold', { businessRef: context.businessRef, holdRef: hold.hold_id }, true).catch(() => undefined);
      throw error;
    }
  },

  async cancelBooking(bookingId: string): Promise<Booking | null> {
    if (isLocalDemoMode) {
      const booking = db.updateBooking(bookingId, { bookingStatus: 'CANCELLED' });
      if (booking) db.recordEvent('booking_cancelled', { bookingId });
      return booking;
    }

    const { businessRef } = bookingApiContext();
    await invokeBookingApi('cancelBooking', { businessRef, bookingRef: bookingId }, true);
    return null;
  },

  async getAvailability(professionalId: string, serviceId: string, date: string): Promise<string[]> {
    if (!isLocalDemoMode) {
      const context = bookingApiContext();
      const from = new Date(`${date}T00:00:00`);
      const to = new Date(`${date}T23:59:59`);
      const slots = await invokeBookingApi<Array<{ starts_at: string }>>('getAvailability', {
        ...context,
        staffRef: professionalId,
        serviceRef: serviceId,
        from: from.toISOString(),
        to: to.toISOString()
      });
      return slots.map(slot => {
        const instant = new Date(slot.starts_at);
        return `${String(instant.getHours()).padStart(2, '0')}:${String(instant.getMinutes()).padStart(2, '0')}`;
      });
    }

    const service = db.getServices().find(candidate => candidate.id === serviceId);
    if (!service) return [];

    const bookedStarts = new Set(
      db.getBookings()
        .filter(booking =>
          booking.professionalId === professionalId &&
          booking.date === date &&
          booking.bookingStatus !== 'CANCELLED'
        )
        .map(booking => booking.startTime)
    );

    const slots: string[] = [];
    for (let hour = 9; hour * 60 + service.durationMinutes <= 18 * 60; hour += 1) {
      const start = `${String(hour).padStart(2, '0')}:00`;
      if (!bookedStarts.has(start)) slots.push(start);
    }
    return slots;
  },

  // Attention Items
  async getAttentionItems(userId: string): Promise<AttentionItem[]> {
    if (isLocalDemoMode) return db.getAttention().filter(item => item.status === 'OPEN');
    const { data, error } = await supabase.from('attention_items').select('*').eq('user_id', userId).eq('status', 'OPEN');
    if (error) {
      if (isLocalDemoMode) return db.getAttention().filter(item => item.status === 'OPEN');
      throw backendError('Loading attention items', error);
    }
    if (!data) return [];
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
