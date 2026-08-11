-- Migration: 0001_marketplace_foundation.sql
-- Description: Create all tables for Nails Source USA with RLS and schema structure.

-- Enable UUID extension if not present
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles (Linked to auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  avatar_url TEXT,
  nail_passport JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. User Roles
CREATE TABLE IF NOT EXISTS user_roles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('CUSTOMER', 'INDEPENDENT_NAIL_TECH', 'SALON_OWNER', 'SALON_STAFF', 'SUPPLIER', 'ADMIN')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(user_id, role)
);

-- 3. Salons
CREATE TABLE IF NOT EXISTS salons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  cover_photo TEXT,
  logo TEXT,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  hours TEXT NOT NULL,
  phone TEXT NOT NULL,
  website TEXT,
  amenities TEXT[] DEFAULT '{}'::text[],
  policies TEXT DEFAULT '',
  rating NUMERIC(3,2) DEFAULT 5.00 NOT NULL,
  review_count INTEGER DEFAULT 0 NOT NULL,
  is_claimed BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Professional Profiles
CREATE TABLE IF NOT EXISTS professional_profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  bio TEXT DEFAULT '',
  avatar TEXT,
  rating NUMERIC(3,2) DEFAULT 5.00 NOT NULL,
  review_count INTEGER DEFAULT 0 NOT NULL,
  workplace_type TEXT NOT NULL CHECK (workplace_type IN ('SALON', 'SALON_SUITE', 'BOOTH_RENTER', 'PRIVATE_STUDIO', 'MOBILE_TRAVEL', 'OTHER')),
  salon_id UUID REFERENCES salons(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  is_private BOOLEAN DEFAULT false NOT NULL,
  languages TEXT[] DEFAULT '{}'::text[],
  experience_years INTEGER DEFAULT 0 NOT NULL,
  certifications TEXT[] DEFAULT '{}'::text[],
  policies TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  hours TEXT NOT NULL,
  phone TEXT NOT NULL,
  website TEXT,
  is_professional_only BOOLEAN DEFAULT false NOT NULL,
  categories TEXT[] DEFAULT '{}'::text[],
  brands TEXT[] DEFAULT '{}'::text[],
  photos TEXT[] DEFAULT '{}'::text[],
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. Services
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Gel', 'Acrylic', 'Nail Art', 'Pedicure', 'Manicure', 'Removal', 'Other')),
  description TEXT DEFAULT '',
  price NUMERIC(10,2) NOT NULL,
  duration_minutes INTEGER NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. Professional Services (Mapping Tech to Services)
CREATE TABLE IF NOT EXISTS professional_services (
  professional_id UUID REFERENCES professional_profiles(id) ON DELETE CASCADE NOT NULL,
  service_id UUID REFERENCES services(id) ON DELETE CASCADE NOT NULL,
  custom_price NUMERIC(10,2),
  custom_duration_minutes INTEGER,
  PRIMARY KEY (professional_id, service_id)
);

-- 8. Portfolio Items
CREATE TABLE IF NOT EXISTS portfolio_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  professional_id UUID REFERENCES professional_profiles(id) ON DELETE CASCADE NOT NULL,
  image_url TEXT NOT NULL,
  title TEXT NOT NULL,
  service_id UUID REFERENCES services(id) ON DELETE SET NULL,
  tags TEXT[] DEFAULT '{}'::text[],
  likes INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 9. Marketplace Fee Rules
CREATE TABLE IF NOT EXISTS marketplace_fee_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  booking_source TEXT NOT NULL CHECK (booking_source IN ('MARKETPLACE_ACQUIRED_BOOKING', 'DIRECT_PROFESSIONAL_BOOKING')),
  booking_fee_flat NUMERIC(10,2) DEFAULT 0.00 NOT NULL,
  service_fee_percent NUMERIC(5,2) DEFAULT 0.00 NOT NULL,
  active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 10. Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID REFERENCES profiles(id) ON DELETE SET NULL NOT NULL,
  professional_id UUID REFERENCES professional_profiles(id) ON DELETE RESTRICT NOT NULL,
  salon_id UUID REFERENCES salons(id) ON DELETE SET NULL,
  service_id UUID REFERENCES services(id) ON DELETE RESTRICT NOT NULL,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  duration_minutes INTEGER NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  deposit NUMERIC(10,2) NOT NULL,
  booking_fee NUMERIC(10,2) NOT NULL,
  service_fee NUMERIC(10,2) NOT NULL,
  total NUMERIC(10,2) NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('UNPAID', 'DEPOSIT_PAID', 'PAID', 'REFUNDED')),
  booking_status TEXT NOT NULL CHECK (booking_status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
  notes TEXT,
  booking_source TEXT NOT NULL CHECK (booking_source IN ('MARKETPLACE_ACQUIRED_BOOKING', 'DIRECT_PROFESSIONAL_BOOKING')),
  checked_in_timestamp TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT unique_tech_time_booking UNIQUE (professional_id, date, start_time)
);

-- 11. Booking Events Lifecycle Audit
CREATE TABLE IF NOT EXISTS booking_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE NOT NULL,
  event_type TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 12. Reviews
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE NOT NULL UNIQUE,
  customer_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  text TEXT NOT NULL,
  photos TEXT[] DEFAULT '{}'::text[],
  verified BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 13. Favorites
CREATE TABLE IF NOT EXISTS favorites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  professional_id UUID REFERENCES professional_profiles(id) ON DELETE CASCADE,
  salon_id UUID REFERENCES salons(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(user_id, professional_id),
  UNIQUE(user_id, salon_id),
  UNIQUE(user_id, supplier_id)
);

-- 14. Attention Items (Dynamic needs action flags)
CREATE TABLE IF NOT EXISTS attention_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL, -- Target user to display this to
  type TEXT NOT NULL CHECK (type IN ('CONFIRMATION_REQUIRED', 'TECH_RUNNING_BEHIND', 'LOW_INVENTORY', 'PROFILE_INCOMPLETE', 'UNCLAIMED_PAYOUT', 'WALKIN_WAITING')),
  priority TEXT NOT NULL CHECK (priority IN ('URGENT', 'IMPORTANT', 'FYI')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  entity_id UUID,
  entity_type TEXT,
  recommended_action TEXT NOT NULL,
  status TEXT DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED')) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  resolved_at TIMESTAMP WITH TIME ZONE
);

-- RLS CONFIGURATION MANDATORY --
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE salons ENABLE ROW LEVEL SECURITY;
ALTER TABLE professional_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE professional_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_fee_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE attention_items ENABLE ROW LEVEL SECURITY;

-- 1. Profiles Policies
CREATE POLICY "Public profiles are viewable by everyone." ON profiles FOR SELECT USING (true);
CREATE POLICY "Users can update their own profile." ON profiles FOR UPDATE USING (auth.uid() = id);

-- 2. User Roles Policies
CREATE POLICY "User roles viewable by self and admins." ON user_roles FOR SELECT USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'ADMIN'));

-- 3. Salons Policies
CREATE POLICY "Salons readable by everyone" ON salons FOR SELECT USING (true);
CREATE POLICY "Salon owners can update their salon info" ON salons FOR UPDATE USING (auth.uid() = owner_id);

-- 4. Professional Profiles Policies
CREATE POLICY "Tech profiles readable by everyone" ON professional_profiles FOR SELECT USING (true);
CREATE POLICY "Techs can update their own profile details" ON professional_profiles FOR UPDATE USING (auth.uid() = user_id);

-- 5. Suppliers Policies
CREATE POLICY "Suppliers readable by everyone" ON suppliers FOR SELECT USING (true);

-- 6. Services Policies
CREATE POLICY "Services readable by everyone" ON services FOR SELECT USING (true);

-- 7. Bookings Policies
CREATE POLICY "Customers can access their own bookings" ON bookings FOR SELECT USING (auth.uid() = customer_id);
CREATE POLICY "Techs can access bookings assigned to them" ON bookings FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM professional_profiles
    WHERE id = bookings.professional_id AND user_id = auth.uid()
  )
);
CREATE POLICY "Customers can create bookings" ON bookings FOR INSERT WITH CHECK (auth.uid() = customer_id);
CREATE POLICY "Assigned techs can modify booking status" ON bookings FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM professional_profiles
    WHERE id = bookings.professional_id AND user_id = auth.uid()
  )
);

-- 8. Reviews Policies
CREATE POLICY "Reviews viewable by everyone" ON reviews FOR SELECT USING (true);
CREATE POLICY "Customers can write reviews for completed bookings they own" ON reviews FOR INSERT WITH CHECK (
  auth.uid() = customer_id AND EXISTS (
    SELECT 1 FROM bookings
    WHERE id = reviews.booking_id AND customer_id = auth.uid() AND booking_status = 'COMPLETED'
  )
);

-- 9. Favorites Policies
CREATE POLICY "Users can view/write their own favorites" ON favorites USING (auth.uid() = user_id);

-- 10. Attention Items Policies
CREATE POLICY "Users can view/resolve attention items meant for them" ON attention_items USING (auth.uid() = user_id);
