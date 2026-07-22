const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function seed() {
  console.log("Fetching your user account...");
  const { data: users, error: userErr } = await supabase.auth.admin.listUsers();
  if (userErr || !users || users.users.length === 0) {
    console.error("No users found! Please register an account first.");
    return;
  }
  const user = users.users[0];
  console.log("Found user:", user.email);

  let project;
  const { data: existingProjects } = await supabase.from('projects').select('*').limit(1);
  
  if (existingProjects && existingProjects.length > 0) {
    project = existingProjects[0];
  } else {
    let orgId;
    const { data: orgs } = await supabase.from('organizations').select('id').limit(1);
    if (orgs && orgs.length > 0) {
      orgId = orgs[0].id;
    } else {
      console.log("No org found, creating one...");
      const { data: newOrg, error: insErr } = await supabase.from('organizations').insert({ name: 'Demo Workspace' }).select().single();
      if (insErr) {
        console.error("Failed to insert org:", insErr);
        return;
      }
      orgId = newOrg.id;
      await supabase.from('organization_members').insert({ workspaceId: orgId, userId: user.id, role: 'OWNER' });
    }
    console.log("Creating project...");
    const { data: p, error: pErr } = await supabase.from('projects').insert({ name: 'Demo Project', organizationId: orgId }).select().single();
    if (pErr) {
        console.error("Failed to insert project:", pErr);
        return;
    }
    project = p;
  }

  console.log("Creating the Demo Interview...");
  const { data: interview, error: intErr } = await supabase
    .from('interviews')
    .insert({
      title: 'Senior Frontend Engineer (Demo)',
      description: 'A test interview for the React developer role.',
      objective: 'Evaluate React and JavaScript fundamentals.',
      aiName: 'Aural',
      aiTone: 'PROFESSIONAL',
      followUpDepth: 'MODERATE',
      language: 'en',
      chatEnabled: true,
      voiceEnabled: true,
      videoEnabled: false,
      userId: user.id,
      projectId: project.id,
      isActive: true,
      publicSlug: 'demo-interview-' + Math.floor(Math.random() * 1000)
    })
    .select().single();

  if (intErr) {
    console.error("Error creating interview:", intErr);
    return;
  }

  console.log("Adding Questions...");
  await supabase.from('questions').insert([
    {
      interviewId: interview.id,
      text: 'Can you explain the difference between Server Components and Client Components in Next.js 14?',
      type: 'TEXT',
      order: 0
    },
    {
      interviewId: interview.id,
      text: 'How do you handle performance optimization when rendering massive lists in React?',
      type: 'TEXT',
      order: 1
    }
  ]);

  console.log("\n=============================================");
  console.log("SUCCESS! Your Demo Interview is completely ready.");
  console.log("You can copy this link and take the interview right now:");
  console.log(`http://localhost:3000/interview/${interview.publicSlug}`);
  console.log("=============================================\n");
}

seed();
