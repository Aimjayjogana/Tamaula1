import Club from '../models/Club.js';
import Player from '../models/Player.js';
import User from '../models/User.js';

export const MESSAGING_ROLES = ['super_admin', 'lga_admin', 'club', 'player'];

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a User filter describing everyone `user` is allowed to message.
 *
 *  super_admin : everyone
 *  lga_admin   : super admins, other LGA admins, clubs and players of their LGA
 *  club        : super admins, their LGA admin, other clubs, their own players
 *  player      : super admins, their LGA admin, their club manager, teammates
 */
async function recipientFilter(user) {
  const base = { _id: { $ne: user._id }, status: { $ne: 'rejected' } };

  if (user.role === 'super_admin') {
    return { ...base, role: { $in: MESSAGING_ROLES } };
  }

  if (user.role === 'lga_admin') {
    const lga = String(user.lga || '').trim();
    const clubs = await Club.find({ lga, status: 'approved' }).select('_id manager');
    const clubIds = clubs.map(club => club._id);
    const managerIds = clubs.map(club => club.manager).filter(Boolean);

    const players = await Player.find({
      club: { $in: clubIds },
      status: 'approved',
      user: { $ne: null }
    }).select('user');

    return {
      ...base,
      $or: [
        { role: 'super_admin' },
        { role: 'lga_admin' },
        { _id: { $in: managerIds } },
        { _id: { $in: players.map(player => player.user) } }
      ]
    };
  }

  if (user.role === 'club') {
    const own = user.club ? await Club.findById(user.club).select('lga') : null;

    const [otherClubs, ownPlayers] = await Promise.all([
      Club.find({ status: 'approved', _id: { $ne: user.club } }).select('manager'),
      user.club
        ? Player.find({ club: user.club, user: { $ne: null } }).select('user')
        : []
    ]);

    return {
      ...base,
      $or: [
        { role: 'super_admin' },
        ...(own ? [{ role: 'lga_admin', lga: own.lga }] : []),
        { _id: { $in: otherClubs.map(club => club.manager).filter(Boolean) } },
        { _id: { $in: ownPlayers.map(player => player.user) } }
      ]
    };
  }

  if (user.role === 'player') {
    const profile = await Player.findOne({ user: user._id }).select('club');
    const club = profile?.club ? await Club.findById(profile.club).select('lga manager') : null;

    const teammates = club
      ? await Player.find({
          club: club._id,
          status: 'approved',
          user: { $ne: null }
        }).select('user')
      : [];

    return {
      ...base,
      $or: [
        { role: 'super_admin' },
        ...(club ? [{ role: 'lga_admin', lga: club.lga }, { _id: club.manager }] : []),
        { _id: { $in: teammates.map(player => player.user) } }
      ]
    };
  }

  return null;
}

/**
 * Describes accounts for display: clubs appear with their club name and logo,
 * players with their name and photo, administrators with the TAMAULA mark.
 */
export async function describeUsers(users) {
  const ids = users.map(user => user._id);

  const [clubs, players] = await Promise.all([
    Club.find({ manager: { $in: ids } }).select('name logo manager'),
    Player.find({ user: { $in: ids } }).select('user fullName profilePicture club').populate('club', 'name logo')
  ]);

  const clubByManager = new Map(clubs.map(club => [String(club.manager), club]));
  const playerByUser = new Map(players.map(player => [String(player.user), player]));

  return users.map(user => {
    const base = { id: user._id, role: user.role, name: user.name, label: '', subtitle: '', avatar: '' };

    if (user.role === 'club') {
      const club = clubByManager.get(String(user._id));
      return { ...base, name: club?.name || user.name, subtitle: club ? user.name : '', label: 'Club', avatar: club?.logo || '' };
    }

    if (user.role === 'player') {
      const player = playerByUser.get(String(user._id));
      return {
        ...base,
        name: player?.fullName || user.name,
        label: player?.club?.name || 'Player',
        clubLogo: player?.club?.logo || '',
        avatar: player?.profilePicture || ''
      };
    }

    if (user.role === 'lga_admin') return { ...base, label: `${user.lga} LGA`, avatar: '/brand.png' };

    return { ...base, label: 'TAMAULA Administration', avatar: '/brand.png' };
  });
}

export async function getContacts(user, { q = '', limit = 40 } = {}) {
  const permitted = await recipientFilter(user);

  if (!permitted) return [];

  let filter = permitted;
  const text = String(q).trim().slice(0, 60);

  if (text) {
    const pattern = { $regex: escapeRegex(text), $options: 'i' };

    // Search by the name people actually see: club name, player name or account name.
    const [clubs, players] = await Promise.all([
      Club.find({ name: pattern }).select('manager').limit(100),
      Player.find({ fullName: pattern, user: { $ne: null } }).select('user').limit(100)
    ]);

    filter = {
      $and: [
        permitted,
        {
          $or: [
            { name: pattern },
            { _id: { $in: clubs.map(club => club.manager).filter(Boolean) } },
            { _id: { $in: players.map(player => player.user) } }
          ]
        }
      ]
    };
  }

  const users = await User.find(filter)
    .select('name role lga')
    .sort('name')
    .limit(Math.min(Math.max(Number(limit) || 40, 1), 100));

  return describeUsers(users);
}

/** Returns the recipient (as a User) if `sender` may message them, otherwise null. */
export async function findAllowedRecipient(sender, recipientId) {
  const filter = await recipientFilter(sender);

  if (!filter) return null;

  return User.findOne({ $and: [filter, { _id: recipientId }] }).select('name role lga');
}

/**
 * Users reached by a broadcast to `audience`, or null if the sender
 * is not allowed to use that audience.
 */
export async function getBroadcastRecipients(sender, audience) {
  if (sender.role === 'super_admin') {
    const roles = {
      everyone: ['lga_admin', 'club', 'player'],
      lga_admins: ['lga_admin'],
      clubs: ['club'],
      players: ['player']
    }[audience];

    if (!roles) return null;

    return User.find({ role: { $in: roles }, status: { $ne: 'rejected' } }).select('_id');
  }

  if (sender.role === 'lga_admin') {
    const lga = String(sender.lga || '').trim();
    const clubs = await Club.find({ lga, status: 'approved' }).select('_id manager');

    if (audience === 'my_clubs') {
      return User.find({ _id: { $in: clubs.map(club => club.manager).filter(Boolean) } }).select('_id');
    }

    if (audience === 'my_players') {
      const players = await Player.find({
        club: { $in: clubs.map(club => club._id) },
        status: 'approved',
        user: { $ne: null }
      }).select('user');

      return players.map(player => ({ _id: player.user }));
    }

    return null;
  }

  if (sender.role === 'club' && audience === 'my_players' && sender.club) {
    const players = await Player.find({
      club: sender.club,
      status: 'approved',
      user: { $ne: null }
    }).select('user');

    return players.map(player => ({ _id: player.user }));
  }

  return null;
}

export const BROADCAST_AUDIENCES = {
  super_admin: [
    { id: 'everyone', label: 'Everyone' },
    { id: 'lga_admins', label: 'All LGA administrators' },
    { id: 'clubs', label: 'All clubs' },
    { id: 'players', label: 'All players' }
  ],
  lga_admin: [
    { id: 'my_clubs', label: 'Clubs in my LGA' },
    { id: 'my_players', label: 'Players in my LGA' }
  ],
  club: [{ id: 'my_players', label: 'My players' }],
  player: []
};
