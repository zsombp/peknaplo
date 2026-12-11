/* Where the app sends its entries. Both empty: the local stand-in (server/standin.py) on the same address.

   When the customer's Supabase project exists (docs/SUPABASE-NEEDS.md), fill in two values from its dashboard,
   Project Settings, API:
     supabaseUrl      the Project URL, like https://abcdefghijklmnop.supabase.co (no slash at the end)
     supabaseAnonKey  the public key: "anon public" (a long eyJ... token) or a "sb_publishable_..." key

   The public key is meant to be public: it can only call the two database functions, which check every entry.
   Never put the service_role key or an "sb_secret_..." key here: the app refuses to start with one
   (LT.checkConfig in js/core.js). After a change: bump the version (js/core.js, sw.js) and deploy
   (tools/deploy_pages.sh). */
window.LT = window.LT || {};
LT.CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: ''
};
