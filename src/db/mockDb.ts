import {
  INITIAL_USERS,
  INITIAL_PROFILES,
  INITIAL_SERVICES,
  INITIAL_PORTFOLIO,
  INITIAL_SALONS,
  INITIAL_SUPPLIERS,
  INITIAL_BOOKINGS,
  INITIAL_ATTENTION,
  INITIAL_FEE_RULES,
  INITIAL_REVIEWS
} from './seeds';
import { User, ProfessionalProfile, Service, PortfolioItem, Salon, Supplier, Booking, Review, AttentionItem, FeeRule } from './types';

// Mock DB wrapper leveraging localStorage for persistence and easy state management
class MockDatabase {
  constructor() {
    this.init();
  }

  private init() {
    if (!localStorage.getItem('users')) localStorage.setItem('users', JSON.stringify(INITIAL_USERS));
    if (!localStorage.getItem('profiles')) localStorage.setItem('profiles', JSON.stringify(INITIAL_PROFILES));
    if (!localStorage.getItem('services')) localStorage.setItem('services', JSON.stringify(INITIAL_SERVICES));
    if (!localStorage.getItem('portfolio')) localStorage.setItem('portfolio', JSON.stringify(INITIAL_PORTFOLIO));
    if (!localStorage.getItem('salons')) localStorage.setItem('salons', JSON.stringify(INITIAL_SALONS));
    if (!localStorage.getItem('suppliers')) localStorage.setItem('suppliers', JSON.stringify(INITIAL_SUPPLIERS));
    if (!localStorage.getItem('bookings')) localStorage.setItem('bookings', JSON.stringify(INITIAL_BOOKINGS));
    if (!localStorage.getItem('attention')) localStorage.setItem('attention', JSON.stringify(INITIAL_ATTENTION));
    if (!localStorage.getItem('feeRules')) localStorage.setItem('feeRules', JSON.stringify(INITIAL_FEE_RULES));
    if (!localStorage.getItem('reviews')) localStorage.setItem('reviews', JSON.stringify(INITIAL_REVIEWS));

    // Default current user to u1 (Sarah, the customer) to start
    if (!localStorage.getItem('current_user_id')) {
      localStorage.setItem('current_user_id', 'u1');
    }
  }

  // Get current active logged-in user
  getCurrentUser(): User {
    const userId = localStorage.getItem('current_user_id') || 'u1';
    return this.getUsers().find(u => u.id === userId) || this.getUsers()[0];
  }

  setCurrentUser(userId: string) {
    localStorage.setItem('current_user_id', userId);
  }

  getUsers(): User[] {
    return JSON.parse(localStorage.getItem('users') || '[]');
  }

  saveUsers(users: User[]) {
    localStorage.setItem('users', JSON.stringify(users));
  }

  getProfiles(): ProfessionalProfile[] {
    return JSON.parse(localStorage.getItem('profiles') || '[]');
  }

  saveProfiles(profiles: ProfessionalProfile[]) {
    localStorage.setItem('profiles', JSON.stringify(profiles));
  }

  getServices(): Service[] {
    return JSON.parse(localStorage.getItem('services') || '[]');
  }

  saveServices(services: Service[]) {
    localStorage.setItem('services', JSON.stringify(services));
  }

  getPortfolio(): PortfolioItem[] {
    return JSON.parse(localStorage.getItem('portfolio') || '[]');
  }

  savePortfolio(portfolio: PortfolioItem[]) {
    localStorage.setItem('portfolio', JSON.stringify(portfolio));
  }

  getSalons(): Salon[] {
    return JSON.parse(localStorage.getItem('salons') || '[]');
  }

  saveSalons(salons: Salon[]) {
    localStorage.setItem('salons', JSON.stringify(salons));
  }

  getSuppliers(): Supplier[] {
    return JSON.parse(localStorage.getItem('suppliers') || '[]');
  }

  saveSuppliers(suppliers: Supplier[]) {
    localStorage.setItem('suppliers', JSON.stringify(suppliers));
  }

  getBookings(): Booking[] {
    return JSON.parse(localStorage.getItem('bookings') || '[]');
  }

  saveBookings(bookings: Booking[]) {
    localStorage.setItem('bookings', JSON.stringify(bookings));
  }

  updateBooking(bookingId: string, changes: Partial<Booking>): Booking | null {
    const bookings = this.getBookings();
    const index = bookings.findIndex(booking => booking.id === bookingId);
    if (index === -1) return null;

    bookings[index] = { ...bookings[index], ...changes };
    this.saveBookings(bookings);
    return bookings[index];
  }

  getAttention(): AttentionItem[] {
    return JSON.parse(localStorage.getItem('attention') || '[]');
  }

  saveAttention(attention: AttentionItem[]) {
    localStorage.setItem('attention', JSON.stringify(attention));
  }

  getFeeRules(): FeeRule[] {
    return JSON.parse(localStorage.getItem('feeRules') || '[]');
  }

  getReviews(): Review[] {
    return JSON.parse(localStorage.getItem('reviews') || '[]');
  }

  saveReviews(reviews: Review[]) {
    localStorage.setItem('reviews', JSON.stringify(reviews));
  }

  createReview(input: Pick<Review, 'bookingId' | 'customerId' | 'customerName' | 'rating' | 'shopRating' | 'text'>): Review {
    const booking = this.getBookings().find(candidate => candidate.id === input.bookingId);
    if (!booking || booking.customerId !== input.customerId) throw new Error('This booking does not belong to you.');
    if (booking.bookingStatus !== 'COMPLETED') throw new Error('Reviews are available after the appointment is completed.');
    if (this.getReviews().some(review => review.bookingId === input.bookingId)) throw new Error('This appointment was already reviewed.');
    if (![input.rating, input.shopRating].every(value => Number.isInteger(value) && value >= 1 && value <= 5)) {
      throw new Error('Ratings must be between 1 and 5.');
    }
    const review: Review = {
      ...input,
      id: `rev_${Date.now()}`,
      professionalRating: input.rating,
      salonRating: input.shopRating,
      photos: [],
      createdTimestamp: new Date().toISOString(),
      verified: true
    };
    this.saveReviews([...this.getReviews(), review]);
    this.recordEvent('review_submitted', { bookingId: input.bookingId });
    return review;
  }

  // Business claiming simulation
  claimBusiness(salonId: string, userId: string): boolean {
    const salons = this.getSalons();
    const index = salons.findIndex(s => s.id === salonId);
    if (index !== -1 && !salons[index].isClaimed) {
      salons[index].isClaimed = true;
      salons[index].ownerId = userId;
      this.saveSalons(salons);

      // Add role to user if not already present
      const users = this.getUsers();
      const userIndex = users.findIndex(u => u.id === userId);
      if (userIndex !== -1 && !users[userIndex].roles.includes('SALON_OWNER')) {
        users[userIndex].roles.push('SALON_OWNER');
        this.saveUsers(users);
      }
      return true;
    }
    return false;
  }

  // Create booking flow
  createBooking(bookingData: Omit<Booking, 'id' | 'createdTimestamp' | 'bookingFee' | 'serviceFee' | 'total'>): Booking {
    const rules = this.getFeeRules();
    const source = bookingData.bookingSource;
    const rule = rules.find(r => r.bookingSource === source) || rules[0];

    const bookingFee = rule.bookingFeeFlat;
    const serviceFee = (bookingData.price * rule.serviceFeePercent) / 100;
    const total = bookingData.price + bookingFee;

    const newBooking: Booking = {
      ...bookingData,
      id: 'b_' + Date.now(),
      bookingFee,
      serviceFee,
      total,
      createdTimestamp: new Date().toISOString()
    };

    const bookings = this.getBookings();
    bookings.push(newBooking);
    this.saveBookings(bookings);

    // If it's a booking requiring confirmation, add attention item for the target host
    if (newBooking.bookingStatus === 'PENDING') {
      const attentionItems = this.getAttention();
      attentionItems.push({
        id: 'att_' + Date.now(),
        type: 'CONFIRMATION_REQUIRED',
        priority: 'URGENT',
        title: 'New Booking Request',
        description: `${newBooking.customerName} requested ${newBooking.serviceName} on ${newBooking.date} at ${newBooking.startTime}.`,
        entityId: newBooking.id,
        entityType: 'booking',
        recommendedAction: 'Approve or Decline',
        status: 'OPEN',
        createdTimestamp: new Date().toISOString()
      });
      this.saveAttention(attentionItems);
    }

    return newBooking;
  }

  // Helper: record action event for analytics
  recordEvent(eventName: string, metadata: any = {}) {
    const events = JSON.parse(localStorage.getItem('analytics_events') || '[]');
    events.push({
      eventName,
      timestamp: new Date().toISOString(),
      userId: localStorage.getItem('current_user_id') || 'u1',
      ...metadata
    });
    localStorage.setItem('analytics_events', JSON.stringify(events));
  }
}

export const db = new MockDatabase();
export default db;
