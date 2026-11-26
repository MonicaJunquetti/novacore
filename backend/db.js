require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = "https://qwswzdkthmnqojoyxmuf.supabase.co";
const supabaseAnonKey = "sb_publishable_aSlk96aeLUbUCsXxzQtVGg_uf0AKL0B";

const supabase = createClient(supabaseUrl, supabaseAnonKey);

console.log("Cliente Supabase conectado com anon key!");

module.exports = supabase;

module.exports = supabase;