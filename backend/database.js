const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

const supabase = createClient(supabaseUrl || "", supabaseKey || "", {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

async function initDb() {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Faltan variables SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_ANON_KEY)"
    );
  }

  const { error } = await supabase.from("users").select("id").limit(1);
  if (error) throw error;
}

module.exports = {
  supabase,
  initDb,
};
