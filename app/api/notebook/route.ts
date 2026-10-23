import {getChatGPTUser} from '../../chatgpt-auth';
import {getDb} from '../../../db';
import {notebooks} from '../../../db/schema';
import {eq} from 'drizzle-orm';
export async function GET(){const u=await getChatGPTUser();if(!u)return Response.json({error:'Sign in required'},{status:401});const rows=await getDb().select().from(notebooks).where(eq(notebooks.owner,u.userId));return Response.json({data:rows[0]?JSON.parse(rows[0].content):null});}
export async function PUT(req:Request){const u=await getChatGPTUser();if(!u)return Response.json({error:'Sign in required'},{status:401});const content=await req.text();if(content.length>2000000)return Response.json({error:'Notebook is too large. Export a backup and reduce the source size.'},{status:413});let d;try{d=JSON.parse(content)}catch{return Response.json({error:'Invalid notebook'},{status:400})}if(!Array.isArray(d.cards)||!Array.isArray(d.sources)||!Array.isArray(d.history))return Response.json({error:'Invalid notebook'},{status:400});await getDb().insert(notebooks).values({owner:u.userId,content}).onConflictDoUpdate({target:notebooks.owner,set:{content}});return Response.json({ok:true});}
