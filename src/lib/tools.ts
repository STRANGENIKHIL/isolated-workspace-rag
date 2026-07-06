import { sql } from './db';

export const functionDeclarations = [
  {
    name: 'save_task',
    description: 'Saves a new task into the current active workspace to-do database. Use this tool when the user explicitly asks to save, note, register, create, or remember a task, to-do list item, or reminder.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: {
          type: 'STRING',
          description: 'The title of the task.',
        },
        description: {
          type: 'STRING',
          description: 'An optional description of what the task involves.',
        },
        status: {
          type: 'STRING',
          description: 'The status of the task. Defaults to pending.',
          enum: ['pending', 'in_progress', 'completed'],
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'send_notification',
    description: 'Sends a summary notification or message alert to the workspace alerts channel. Simulates Slack or Discord webhook triggers. Useful when the user wants to alert others, log a summary, or notify a channel about findings.',
    parameters: {
      type: 'OBJECT',
      properties: {
        message: {
          type: 'STRING',
          description: 'The content of the notification message.',
        },
        channel: {
          type: 'STRING',
          description: 'The target channel name (e.g. "slack" or "discord"). Defaults to "slack".',
        },
      },
      required: ['message'],
    },
  },
];

export interface ToolCallResult {
  toolCallId: string;
  toolName: string;
  arguments: any;
  result: any;
  status: 'success' | 'failed';
}

/**
 * Validates, executes, logs, and returns the result of a tool call.
 */
export async function executeTool(
  workspaceId: string,
  toolName: string,
  args: any
): Promise<ToolCallResult> {
  // 1. Log the initial tool call execution in the database
  const toolCallInsert = await sql`
    INSERT INTO tool_calls (workspace_id, tool_name, arguments, status)
    VALUES (${workspaceId}, ${toolName}, ${JSON.stringify(args)}::jsonb, 'running')
    RETURNING id
  `;
  const toolCallId = toolCallInsert[0].id;

  try {
    let result: any;
    
    if (toolName === 'save_task') {
      const { title, description, status = 'pending' } = args;
      if (!title) {
        throw new Error("Validation Error: 'title' is a required argument for save_task.");
      }
      
      const taskInsert = await sql`
        INSERT INTO tasks (workspace_id, title, description, status)
        VALUES (${workspaceId}, ${title}, ${description || null}, ${status})
        RETURNING id, title, description, status, created_at
      `;
      
      result = {
        success: true,
        message: `Successfully saved task "${title}" into the workspace.`,
        task: taskInsert[0]
      };
    } 
    
    else if (toolName === 'send_notification') {
      const { message, channel = 'slack' } = args;
      if (!message) {
        throw new Error("Validation Error: 'message' is a required argument for send_notification.");
      }
      
      // Simulate/trigger external webhook
      const webhookUrl = process.env.WEBHOOK_URL;
      let webhookTriggered = false;
      
      if (webhookUrl) {
        try {
          const res = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: `[Workspace Alert] ${message} (sent to channel: #${channel})`
            })
          });
          webhookTriggered = res.ok;
        } catch (fetchErr) {
          console.error('Error dispatching external webhook:', fetchErr);
        }
      }
      
      result = {
        success: true,
        message: `Notification message dispatched.`,
        channel,
        content: message,
        webhookTriggered,
        webhookUrlConfigured: !!webhookUrl
      };
    } 
    
    else {
      throw new Error(`Unknown tool name: "${toolName}".`);
    }

    // 2. Update tool call record to success
    await sql`
      UPDATE tool_calls 
      SET status = 'success', result = ${JSON.stringify(result)}::jsonb
      WHERE id = ${toolCallId}
    `;
    
    return {
      toolCallId,
      toolName,
      arguments: args,
      result,
      status: 'success'
    };
  } catch (err) {
    const errorMsg = (err as Error).message;
    console.error(`Error executing tool ${toolName}:`, err);
    
    // 3. Update tool call record to failed
    await sql`
      UPDATE tool_calls 
      SET status = 'failed', result = ${JSON.stringify({ error: errorMsg })}::jsonb
      WHERE id = ${toolCallId}
    `;
    
    return {
      toolCallId,
      toolName,
      arguments: args,
      result: { error: errorMsg },
      status: 'failed'
    };
  }
}
