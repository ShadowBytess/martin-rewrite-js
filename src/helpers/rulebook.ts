import type {GuildRule} from "../database/moderationDatabase.js";

export const defaultRules: Readonly<GuildRule[]> =
	[
		{ Number: 1,  Title: "Follow Discord's Terms of Service", 				Details: "You must follow Discord's Terms of Service and Community Guidelines at all times. Any violation of platform rules will result in immediate moderation action and may lead to removal from the server. Compliance is mandatory at all times." },
		{ Number: 2,  Title: "No NSFW or Explicit Content", 							Details: "Do not post, share, link, or describe any NSFW material. This includes sexual content, nudity, sexually suggestive material, graphic violence, or gore. Absolutely no explicit content is allowed in this server under any circumstances." },
		{ Number: 3,  Title: "No Sexual Content Involving Minors", 				Details: "Sexual discussions, sexual roleplay, sexual jokes, or suggestive comments involving minors are strictly prohibited. This rule has zero tolerance and violations will result in severe consequences." },
		{ Number: 4,  Title: "No Discrimination or Hate Speech", 					Details: "Slurs, hateful language, harassment, or targeting others based on race, gender, sexuality, religion, disability, or other personal traits is not allowed. All members are expected to maintain a respectful and inclusive environment." },
		{ Number: 5,  Title: "No Spamming or Flooding", 									Details: "Sending repeated messages, excessive emojis, mass reactions, or flooding channels with unnecessary content is prohibited. Disruptive behavior that interferes with conversation will result in moderation action." },
		{ Number: 6,  Title: "No Political Discussions", 									Details: "Political debates, arguments, campaigning, or controversial political topics are not allowed unless explicitly approved by staff. This rule exists to maintain a drama-free environment." },
		{ Number: 7,  Title: "Proper Use of Channels and Pings", 					Details: "Channels and role mentions must be used only for their intended purpose. Excessive or unnecessary pinging is not allowed. Misuse of server tools may result in restricted permissions." },
		{ Number: 8,  Title: "No AI-Generated Images", 										Details: "Posting AI-generated images is not permitted. Claiming AI-generated artwork as your own creation is strictly prohibited and may lead to disciplinary action." },
		{ Number: 9,  Title: "Age Requirements", 													Details: "Members must be between 13 and 19 years old. Members who are now over 19 are only allowed to remain in the server if they originally joined while they were within the permitted age range. Anyone who did not join within the required age range will be removed from the server." },
		{ Number: 10, Title: "No Unsolicited Direct Messages", 						Details: "Do not send direct messages to other members without their permission. Respect personal boundaries and privacy at all times. Repeated violations may lead to disciplinary action." },
		{ Number: 11, Title: "No Romantic or Sexual Solicitation", 				Details: "Seeking romantic or sexual relationships within the server or through DMs is not allowed. Any attempts to pressure or pursue members in this way will result in moderation action." },
		{ Number: 12, Title: "Do Not Make Others Uncomfortable", 					Details: "Behavior that makes others feel unsafe, pressured, harassed, or uncomfortable is prohibited. Members must maintain a safe and respectful community space." },
		{ Number: 13, Title: "English Only", 															Details: "All messages and conversations within the server must be in English to ensure proper moderation and accessibility for staff. Non-compliance may result in message removal or warning." },
		{ Number: 14, Title: "Direct Messages Are Subject to Moderation", Details: "If rule-breaking behavior in DMs is reported and verified, it may result in moderation action within the server. Server rules apply to server-related interactions, including private messages." },
		{ Number: 15, Title: "No Public Callouts", 												Details: "Do not publicly accuse, confront, or shame other members. All reports must be sent to staff privately. Public callouts may result in disciplinary action." },
		{ Number: 16, Title: "Follow Moderator Instructions", 						Details: "Moderators have full authority to interpret and enforce these rules. Ignoring, arguing against, or refusing moderator instructions may result in warnings, restrictions, or removal."},
	];

export const defaultRulebook = new Map(defaultRules.map((r) => [r.Number, r]));

/// <summary>"Rule 4 – No Discrimination or Hate Speech: ..." (null for an unknown number).</summary>
export const describe = (rules: Map<number, GuildRule>, number: number): string | null => {const r = rules.get(number); return r ? `Rule ${r.Number} – ${r.Title}: ${r.Details}` : null;}

/// <summary>Text used for the audit log, DM and mod log: rule line plus the moderator's note.</summary>
export function combine(rules: Map<number, GuildRule>, note: string, number?: number) {
	const hasNote = note !== null && note !== "No reason provided";
	if (!number) return note;
	const rule = describe(rules, number);
	if (!rule) return note;
	return hasNote ? `${rule}\nModerator note: ${note}` : rule;
}