// ─────────────────────────────────────────────────────────────
//  Sheru Bhai's Dawat — site configuration
//  Paste your Supabase project values here (Project Settings → API).
//  Leave them empty to run in DEMO MODE (orders are saved only in
//  this browser, handy for trying the site and /admin locally).
// ─────────────────────────────────────────────────────────────
window.DAWAT_CONFIG = {
  SUPABASE_URL: "https://mufxgwgcohktyhvbxina.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im11Znhnd2djb2hrdHlodmJ4aW5hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzOTM4MTcsImV4cCI6MjExMTk2OTgxN30.8Wyx6_8YLsYmyF9ygB2hPMBkomcFhlYJNasr0VEqUpo", // anon public key (safe to expose)

  RESTAURANT_NAME: "Sheru Bhai's Dawat",
  TAGLINE: "Ghop ghop dollars mein!",
  PHONE: "",              // shown in footer, e.g. "+91 98765 43210"
  ADDRESS: "",            // shown in footer
  HOURS: "",              // e.g. "12:00 PM – 11:00 PM"

  // WhatsApp number that receives order messages (with country code, e.g. "919876543210").
  // Leave empty to use PHONE. If both are empty, the WhatsApp button is hidden.
  WHATSAPP: "",

  // Pickup time slots offered at checkout (24-hour "HH:MM", local time).
  // Leave empty to offer slots for the next few hours.
  OPEN_TIME: "",          // e.g. "12:00"
  CLOSE_TIME: "",         // e.g. "23:00"
  SLOT_MINUTES: 15,       // gap between pickup slots
  PREP_MINUTES: 20,       // earliest pickup is this many minutes from now
};
