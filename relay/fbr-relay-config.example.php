<?php
// Copy to fbr-relay-config.php ONE FOLDER ABOVE public_html, never inside it.
return [
    // Generate with: openssl rand -hex 32. Same value as FBR_RELAY_KEY in Vercel.
    'key' => '',
    // Keep false until FBR has approved this server's IP and you are ready to go live.
    'allow_production' => false,
];
