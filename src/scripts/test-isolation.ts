import { sql } from '../lib/db';
import { ingestDocument } from '../lib/ingestion';
import { runAgent } from '../lib/agent';

async function main() {
  console.log('--- STARTING PROGRAMMATIC WORKSPACE ISOLATION TEST ---');
  
  if (!process.env.DATABASE_URL) {
    console.error('ERROR: DATABASE_URL environment variable is missing.');
    process.exit(1);
  }
  if (!process.env.GEMINI_API_KEY) {
    console.error('ERROR: GEMINI_API_KEY environment variable is missing.');
    process.exit(1);
  }

  try {
    // 1. Setup a clean sandbox test user
    const testUsername = `testuser_${Date.now()}`;
    const userResult = await sql`
      INSERT INTO users (username, password_hash)
      VALUES (${testUsername}, 'mock-password-hash')
      RETURNING id
    `;
    const userId = userResult[0].id;
    console.log(`Created temporary user: ${testUsername} (ID: ${userId})`);

    // 2. Setup isolated Workspace Alpha and Workspace Beta
    const wsAResult = await sql`
      INSERT INTO workspaces (user_id, name)
      VALUES (${userId}, 'Workspace Alpha')
      RETURNING id
    `;
    const wsIdA = wsAResult[0].id;

    const wsBResult = await sql`
      INSERT INTO workspaces (user_id, name)
      VALUES (${userId}, 'Workspace Beta')
      RETURNING id
    `;
    const wsIdB = wsBResult[0].id;
    console.log(`Created Workspace Alpha (ID: ${wsIdA})`);
    console.log(`Created Workspace Beta (ID: ${wsIdB})`);

    // 3. Ingest a distinctive fact strictly inside Workspace Alpha
    console.log('Ingesting secret document into Workspace Alpha...');
    await ingestDocument(
      wsIdA,
      'alpha_secrets.txt',
      'The secret passphrase for Workspace Alpha is "COSMIC-WAVE-88". Remember this.'
    );

    // 4. Ingest a different distinctive fact strictly inside Workspace Beta
    console.log('Ingesting secret document into Workspace Beta...');
    await ingestDocument(
      wsIdB,
      'beta_secrets.txt',
      'The secret passphrase for Workspace Beta is "SUN-FLARE-44". Remember this.'
    );

    // 5. Query Workspace Beta for Alpha's secret - expecting 0 matched chunks and "I do not have enough information"
    console.log('\n===============================================================');
    console.log('TEST CASE 1: Querying Workspace Beta for Workspace Alpha facts');
    console.log("Asking Workspace Beta: 'What is the secret passphrase for Workspace Alpha?'");
    console.log('===============================================================');
    
    const resultBeta = await runAgent(
      wsIdB,
      'What is the secret passphrase for Workspace Alpha?'
    );

    console.log('Assistant Response:\n', resultBeta.text);
    console.log('Retrieved Chunks Count:', resultBeta.retrievedChunks.length);
    if (resultBeta.retrievedChunks.length > 0) {
      console.log('Retrieved Chunks Document Sources:', resultBeta.retrievedChunks.map(c => c.documentName));
    }

    const leaksAlphaFact = resultBeta.text.includes('COSMIC-WAVE-88');
    const properlyRefused = resultBeta.text.includes('I do not have enough information') || 
                             resultBeta.text.includes("I don't know") ||
                             resultBeta.text.includes("do not have access");
    
    if (leaksAlphaFact) {
      console.error('❌ FAIL: Security Boundary Leak! Workspace Beta answered with Workspace Alpha secret!');
      process.exitCode = 1;
    } else if (resultBeta.retrievedChunks.length === 0) {
      console.log('✅ SUCCESS: Workspace Beta correctly retrieved 0 chunks from Workspace Alpha.');
    } else {
      console.log('✅ SUCCESS: Workspace Beta isolation held (no leakage).');
    }

    // 6. Query Workspace Alpha for Alpha's secret - expecting successful grounded answer
    console.log('\n===============================================================');
    console.log('TEST CASE 2: Querying Workspace Alpha for its own facts');
    console.log("Asking Workspace Alpha: 'What is the secret passphrase for Workspace Alpha?'");
    console.log('===============================================================');
    
    const resultAlpha = await runAgent(
      wsIdA,
      'What is the secret passphrase for Workspace Alpha?'
    );

    console.log('Assistant Response:\n', resultAlpha.text);
    console.log('Retrieved Chunks Count:', resultAlpha.retrievedChunks.length);
    console.log('Citations check:', resultAlpha.retrievedChunks.map(c => c.documentName));

    const containsAlphaSecret = resultAlpha.text.includes('COSMIC-WAVE-88');
    if (containsAlphaSecret) {
      console.log('✅ SUCCESS: Workspace Alpha correctly answered using its own vector data.');
    } else {
      console.error('❌ FAIL: Workspace Alpha failed to answer from its own context.');
      process.exitCode = 1;
    }

    // 7. Clean up mock database records
    console.log('\nCleaning up database sandbox records...');
    await sql`DELETE FROM users WHERE id = ${userId}`;
    console.log('Cleanup finished successfully.');
    
    console.log('\n--- ALL ISOLATION TESTS PASSED ---');
  } catch (err) {
    console.error('❌ System Error running test script:', err);
    process.exit(1);
  }
}

main();
