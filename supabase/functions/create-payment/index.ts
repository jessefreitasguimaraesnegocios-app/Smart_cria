// Compatibility endpoint for clients installed before the InfinitePay cutover.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve((request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  return Response.json(
    { success: false, error: "Abra novamente o Smart Cria para usar o checkout InfinitePay." },
    { status: 410, headers: corsHeaders },
  );
});
