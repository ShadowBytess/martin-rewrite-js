import {type Snowflake} from "discord.js";
import {db} from "./database.js";
import {fixedGuildId} from "../helpers/modAccess.js";
import {defaultRulebook} from "../helpers/rulebook.js";

export type ModerationCase = Readonly<{
	Id: string;
	GuildId: Snowflake;
	TargetId: Snowflake;
	ModeratorId: Snowflake;
	Action: string;
	Reason: string;
	CreatedAt: Date;
	DurationMinutes: number | null;
}>;

export type GuildRule = Readonly<{
	Number: number;
	Title: string;
	Details: string;
}>;

// <summary>The roles /verify swaps: GiveRoleId is added, RemoveRoleId (optional) is taken away.</summary>
export type VerifyConfig = Readonly<{
	GiveRoleId: Snowflake;
	RemoveRoleId: Snowflake | null;
}>;

export function initialize() {
	db.pragma("journal_mode = WAL");
	db.exec(`
		CREATE TABLE IF NOT EXISTS ModerationCases (
			Id INTEGER PRIMARY KEY AUTOINCREMENT,
			GuildId TEXT NOT NULL,
			TargetId TEXT NOT NULL,
			ModeratorId TEXT NOT NULL,
			Action TEXT NOT NULL,
			Reason TEXT NOT NULL,
			CreatedAt TEXT NOT NULL,
			DurationMinutes INTEGER NULL
		);
		CREATE INDEX IF NOT EXISTS IX_ModerationCases_GuildTarget
			ON ModerationCases (GuildId, TargetId, Id DESC);
		CREATE TABLE IF NOT EXISTS GuildSettings (
			GuildId TEXT PRIMARY KEY,
			LogChannelId TEXT NULL
		);
		CREATE TABLE IF NOT EXISTS ActionRoles (
			GuildId TEXT NOT NULL,
			Action TEXT NOT NULL,
			RoleId TEXT NOT NULL,
			PRIMARY KEY (GuildId, Action, RoleId)
		);
		CREATE TABLE IF NOT EXISTS VerifyConfig (
			GuildId TEXT PRIMARY KEY,
			GiveRoleId TEXT NOT NULL,
			RemoveRoleId TEXT NULL
		);
		CREATE TABLE IF NOT EXISTS ChatReviveRole (
			GuildId TEXT PRIMARY KEY,
			RoleId TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS GuildRules (
			GuildId TEXT NOT NULL,
			RuleNumber INTEGER NOT NULL,
			Title TEXT NOT NULL,
			Details TEXT NOT NULL,
			PRIMARY KEY (GuildId, RuleNumber)
		);
	`);

	const rows = db.prepare<[], { name: string }>(`PRAGMA table_info(ModerationCases);`).all();

	const hasRuleNumber = rows.some(
		(row) => row.name.toLowerCase() === "rulenumber"
	);

	if (hasRuleNumber)
	{
		db.prepare(`ALTER TABLE ModerationCases DROP COLUMN RuleNumber;`).run();
	}
}

// <summary>Roles assigned to each command with /configure. Commands with no entry use the default Discord permission.</summary>
export function getActionRoles(guildId: Snowflake): Map<string, Set<Snowflake>> {
	const rows = db.prepare("SELECT Action, RoleId FROM ActionRoles WHERE GuildId = $guild;").all({ guild: guildId });
	const map = new Map<string, Set<Snowflake>>();
	for (const row of rows as {RoleId: Snowflake, Action: string}[]) {
		if (!row.RoleId) continue;
		const action = row.Action;
		let set = map.get(action);
		if (!set) {
			set = new Set<Snowflake>();
			map.set(action, set);
		}
		set.add(row.RoleId);
	}
	return map;
}

export function getRoleActions(guildId: Snowflake, roleId: Snowflake) {
	const rows = db.prepare("SELECT Action FROM ActionRoles WHERE GuildId = $guild AND RoleId = $role;").all({
		guild: guildId,
		role: roleId
	});
	const actions = new Set<string>();
	for (const row of rows as { Action: string }[]) {
		actions.add(row.Action);
	}
	return actions;
}

// <summary>Sets exactly which commands a role may use (an empty set removes the role from every command).</summary>
export function setRoleActions(guildId: Snowflake, roleId: Snowflake, actions: Iterable<string>) {
	const deleteStmt = db.prepare("DELETE FROM ActionRoles WHERE GuildId = $guild AND RoleId = $role;");
	const insertStmt = db.prepare("INSERT OR IGNORE INTO ActionRoles (GuildId, Action, RoleId) VALUES ($guild, $action, $role);");
	const transactions = db.transaction((actions: Iterable<string>) => {
		deleteStmt.run({guild: guildId, role: roleId});
		for (const action of actions) {
			insertStmt.run({guild: guildId, action: action, role: roleId});
		}
	});
	transactions(actions);
}

export function getChatReviveRole(guildId: Snowflake): Snowflake | null {
	const res = db.prepare("SELECT RoleId FROM ChatReviveRole WHERE GuildId = $guild;").get({guild: guildId});
	return(typeof res === "string" ? res : null);
}

export function setChatReviveRole(guildId: Snowflake, roleId?: Snowflake) {
	const stmt = db.prepare(!roleId ? "DELETE FROM ChatReviveRole WHERE GuildId = $guild;" : "INSERT INTO ChatReviveRole (GuildId, RoleId) VALUES ($guild, $role) ON CONFLICT(GuildId) DO UPDATE SET RoleId = excluded.RoleId;");
	stmt.bind({guild: guildId});
	if (roleId !== null) stmt.bind({role: roleId});
	stmt.run();
}

export function getVerifyConfig(guildId: Snowflake): VerifyConfig | null {
	const config = db.prepare("SELECT GiveRoleId, RemoveRoleId FROM VerifyConfig WHERE GuildId = $guild;").get({guild: guildId}) as VerifyConfig;
	if (!config || !config.GiveRoleId) return null;
	const remove: Snowflake | null = !(config.RemoveRoleId === null) ? config.RemoveRoleId : null;
	return {GiveRoleId: config.GiveRoleId, RemoveRoleId: remove};
}

export function setVerifyConfig(guildId: Snowflake, giveRoleId: Snowflake, removeRoleId?: Snowflake) {
	db.prepare(`
		INSERT INTO VerifyConfig (GuildId, GiveRoleId, RemoveRoleId) 
		VALUES ($guild, $give, $remove)
		ON CONFLICT(GuildId) DO UPDATE SET GiveRoleId = $give, RemoveRoleId = $remove
	`).run({guild: guildId, give: giveRoleId, remove: removeRoleId ?? null});
}

export function clearVerifyConfig(guildId: Snowflake) {
	db.prepare("DELETE FROM VerifyConfig WHERE GuildId = $guild;").run({guild: guildId});
}

export function getRules(guildId: Snowflake) {
	const dbRules = db.prepare(`
		SELECT RuleNumber, Title, Details 
		FROM GuildRules 
		WHERE GuildId = $guild 
		ORDER BY RuleNumber;
	`).all({guild: guildId}) as { RuleNumber: number, Title: string, Details: string }[];
	const rules = new Map<number, GuildRule>();
	for (const rule of dbRules) {
		rules.set(rule.RuleNumber, { Number: rule.RuleNumber, Title: rule.Title, Details: rule.Details });
	}
	if (guildId == fixedGuildId || rules.size === 0) return defaultRulebook;
	return rules;
}

// <summary>Replaces the stored rules of a guild with the given list.</summary>
export function replaceRules(guildId: Snowflake, rules: Iterable<GuildRule>) {
	const deleteStmt = db.prepare("DELETE FROM GuildRules WHERE GuildId = $guild;");
	const insertStmt = db.prepare(`
		INSERT INTO GuildRules (GuildId, RuleNumber, Title, Details)
		VALUES ($guild, $number, $title, $details);
	`);
	const transactions = db.transaction((rules: Iterable<GuildRule>) => {
		deleteStmt.run({ guild: guildId });
		for (const rule of rules) {
			insertStmt.run({ guild: guildId, number: rule.Number, title: rule.Title, details: rule.Details });
		}
	});
	transactions(rules);
}

export function addCase(guildId: Snowflake, targetId: Snowflake, moderatorId: Snowflake,
	action: string, reason: string, durationMinutes: number | null = null): bigint
{
	const result = db.prepare(`
		INSERT INTO ModerationCases (GuildId, TargetId, ModeratorId, Action, Reason, CreatedAt, DurationMinutes)
		VALUES ($guild, $target, $moderator, $action, $reason, $created, $duration);
	`).run({
		guild: guildId,
		target: targetId,
		moderator: moderatorId,
		action: action,
		reason: reason,
		created: Date.now(),
		duration: durationMinutes ?? null
	});
	return BigInt(result.lastInsertRowid) ?? 0;
}

export function getCases(guildId: Snowflake, targetId: Snowflake, limit: number = 10) {
	const dbCases = db.prepare(`
		SELECT Id, GuildId, TargetId, ModeratorId, Action, Reason, CreatedAt, DurationMinutes
		FROM ModerationCases 
		WHERE GuildId = $guild AND TargetId = $target
		ORDER BY Id DESC LIMIT $limit;
	`).all({
		guild: guildId,
		target: targetId,
		limit: Math.min(Math.max(limit, 1), 25)
	}) as ModerationCase[];

	const cases: ModerationCase[] = [];

	for (const c of dbCases) {
		cases.push({ ...c, DurationMinutes: !c.DurationMinutes ? null : c.DurationMinutes });
	}
	return cases;
}

export function getLogChannel(guildId: Snowflake) {
	const value = db.prepare(`
		SELECT LogChannelId 
		FROM GuildSettings 
		WHERE GuildId = $guild;
	`).get({ guild: guildId });

	return (typeof value === "string" ? value : null)
}

export function setLogChannel(guildId: Snowflake, channelId?: Snowflake) {
	db.prepare(`
		INSERT INTO GuildSettings (GuildId, LogChannelId) 
		VALUES ($guild, $channel)
		ON CONFLICT(GuildId)
				DO UPDATE SET LogChannelId = excluded.LogChannelId
	`).run({ guild: guildId, channel: channelId ? channelId : null })
}