-- Where the visit behind a "play" row came from: the ?ref= tag in the link, else the linking
-- site's name ("reddit.com"), else "direct". Null on other events and on rows from before this.
ALTER TABLE plays ADD COLUMN ref TEXT;
