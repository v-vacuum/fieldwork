/** Idempotent schema, applied on every boot. Kept in code so serverless bundles carry it. */
export const SCHEMA = `
create table if not exists agency (
  id int primary key default 1 check (id = 1),
  name text not null,
  timezone text not null default 'America/Edmonton',
  reply_email text not null default '',
  logo_data_url text
);

create table if not exists clients (
  id serial primary key,
  name text not null,
  contact_name text not null default '',
  contact_email text not null default ''
);

create table if not exists campaigns (
  id serial primary key,
  client_id int not null references clients(id),
  name text not null,
  start_date date not null,
  end_date date not null,
  client_pays numeric(12,2) not null default 0 check (client_pays >= 0),
  cost_budget numeric(12,2) not null default 0 check (cost_budget >= 0),
  primary_goal text not null check (primary_goal in ('interactions','samples','leads')),
  planned_event_count int not null default 0 check (planned_event_count >= 0),
  status text not null default 'draft' check (status in ('draft','active','completed')),
  created_at timestamptz not null default now()
);

create table if not exists locations (
  id serial primary key,
  name text not null,
  address text not null default '',
  city text not null default '',
  contact_name text not null default '',
  contact_email text not null default '',
  contact_phone text not null default ''
);
alter table locations add column if not exists lat double precision check (lat between -90 and 90);
alter table locations add column if not exists lng double precision check (lng between -180 and 180)
  constraint locations_coordinates_paired check ((lat is null) = (lng is null));
create unique index if not exists locations_identity on locations (lower(name), lower(address), lower(city));

create table if not exists events (
  id serial primary key,
  campaign_id int not null references campaigns(id) on delete cascade,
  location_id int not null references locations(id),
  date date not null,
  start_time time not null,
  end_time time not null,
  cost_budget numeric(12,2) not null default 0 check (cost_budget >= 0),
  status text not null default 'unscheduled'
    check (status in ('unscheduled','requested','confirmed','declined','needs_results','complete','cancelled')),
  notes text not null default '',
  response_token text unique,
  requested_at timestamptz,
  responded_at timestamptz,
  confirmed_at timestamptz,
  decline_reason text,
  reminder_sent_at timestamptz,
  completed_at timestamptz
);
alter table events add column if not exists ics_sequence int not null default 0;
alter table events add column if not exists meet_url text check (meet_url like 'https://meet.google.com/%');
create index if not exists events_campaign on events (campaign_id);
create index if not exists events_date on events (date);

create table if not exists staff (
  id serial primary key,
  name text not null,
  email text not null default '',
  hourly_rate numeric(8,2) not null default 0 check (hourly_rate >= 0)
);

create table if not exists assignments (
  id serial primary key,
  event_id int not null references events(id) on delete cascade,
  staff_id int not null references staff(id) on delete cascade,
  scheduled_hours numeric(6,2) not null check (scheduled_hours >= 0),
  actual_hours numeric(6,2) check (actual_hours >= 0),
  unique (event_id, staff_id)
);

create table if not exists inventory_items (
  id serial primary key,
  campaign_id int not null references campaigns(id) on delete cascade,
  name text not null
);

create table if not exists inventory_records (
  event_id int not null references events(id) on delete cascade,
  item_id int not null references inventory_items(id) on delete cascade,
  quantity_sent int not null default 0 check (quantity_sent >= 0),
  quantity_left int check (quantity_left >= 0),
  primary key (event_id, item_id)
);

create table if not exists expenses (
  id serial primary key,
  event_id int not null references events(id) on delete cascade,
  category text not null check (category in ('travel','materials','vendor','other')),
  amount numeric(12,2) not null check (amount >= 0),
  note text not null default ''
);

create table if not exists results (
  event_id int primary key references events(id) on delete cascade,
  interactions int check (interactions >= 0),
  samples int check (samples >= 0),
  leads int check (leads >= 0),
  sales numeric(12,2) check (sales >= 0)
);

create table if not exists emails (
  id serial primary key,
  event_id int references events(id) on delete set null,
  kind text not null,
  to_address text not null,
  subject text not null,
  html text not null,
  ics text,
  delivered_via text not null,
  sent_at timestamptz not null default now()
);
`;
