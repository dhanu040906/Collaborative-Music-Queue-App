const localTracks = require('../services/localTracks');

exports.search = async (req, res) => {
  res.json(await localTracks.search(req.query.q));
};
