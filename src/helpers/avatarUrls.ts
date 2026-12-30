import { CDN, type Snowflake } from 'discord.js';

const cdn = new CDN();

export class AvatarUrls {
	private static extension(hash: string): 'gif' | 'png' {
		return hash.startsWith('a_') ? 'gif' : 'png';
	}

	public static user(userId: Snowflake, hash: string | null): string | null {
		if (!hash) return null;
		return cdn.avatar(userId, hash, {
			size: 256,
			extension: this.extension(hash)
		});
	}

	public static guild(guildId: Snowflake, userId: Snowflake, hash: string | null): string | null {
		if (!hash) return null;
		return cdn.guildMemberAvatar(guildId, userId, hash, {
			size: 256,
			extension: this.extension(hash)
		});
	}
}