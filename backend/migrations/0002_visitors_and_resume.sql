-- Where each visitor connects from: one row per visitor and IP address. Shown only in /admin.
CREATE TABLE visitor_networks (
    visitor_hash text NOT NULL,
    ip           text NOT NULL,
    country      text NOT NULL DEFAULT '',
    region       text NOT NULL DEFAULT '',
    city         text NOT NULL DEFAULT '',
    asn          bigint,
    first_seen   timestamptz(3) NOT NULL,
    last_seen    timestamptz(3) NOT NULL,
    PRIMARY KEY (visitor_hash, ip)
);
CREATE INDEX visitor_networks_last_seen ON visitor_networks (last_seen);

-- Names of internet providers by network number (ASN), so each is looked up once.
CREATE TABLE isps (
    asn        bigint PRIMARY KEY,
    name       text NOT NULL,
    created_at timestamptz(3) NOT NULL
);

CREATE INDEX site_page_views_visitor ON site_page_views (visitor_hash);
CREATE INDEX site_engagement_visitor ON site_engagement (visitor_hash);

-- One row per click on a résumé link.
CREATE TABLE resume_downloads (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source       text NOT NULL,
    visitor_hash text NOT NULL,
    created_at   timestamptz(3) NOT NULL
);
CREATE INDEX resume_downloads_visitor ON resume_downloads (visitor_hash);

-- What people chose to share in the optional form after a download. '' means left blank.
CREATE TABLE resume_contacts (
    id           uuid PRIMARY KEY,
    name         varchar(60) NOT NULL,
    email        varchar(254) NOT NULL,
    company      varchar(100) NOT NULL,
    message      varchar(1000) NOT NULL,
    visitor_hash text NOT NULL,
    created_at   timestamptz(3) NOT NULL
);
CREATE INDEX resume_contacts_visitor ON resume_contacts (visitor_hash, created_at);
