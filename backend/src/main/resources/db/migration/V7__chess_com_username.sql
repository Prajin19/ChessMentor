-- The public Chess.com profile a user has added. Several users may add the same one, because
-- Chess.com offers no way to prove whose it is.
ALTER TABLE users ADD COLUMN chess_com_username VARCHAR(50);
