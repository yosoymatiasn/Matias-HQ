const { migrationFixture } = require('./fixtures.cjs');
const album = 'spotify:album:4LH4d3cOWNNsVw41Gqt2kv',
  track = 'spotify:track:0000000000000000000001';
function musicFixture() {
  const f = migrationFixture();
  Object.assign(f.areas[0].tasks[0], {
    spotify: album,
    spotifyProgress: {
      track,
      position: 30000,
      duration: 180000,
      title: 'Scene <soundtrack>',
      albumTrack: 1,
      albumTotal: 3,
    },
  });
  return f;
}
const setupPlayback = `(()=>{
  const album='${album}',track='${track}';
  window.musicCalls=[];
  spotifyConnection={clientId:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',refreshToken:'synthetic'};
  musicDevice={id:'synthetic',player:{activateElement:async()=>{},togglePlay:async()=>{window.musicCalls.push(['toggle'])},nextTrack:async()=>{window.musicCalls.push(['next'])},previousTrack:async()=>{window.musicCalls.push(['previous'])},seek:async(position)=>{window.musicCalls.push(['seek',position])},disconnect:()=>{window.musicCalls.push(['disconnect'])}}};
  window.originalMusicDevice=musicDevice;
  musicSelection={uri:album,label:'Listening album',taskId:'submit'};
  musicAlbumOrder.set(album,{indices:new Map([[track,1]]),total:3,complete:true});
  musicPlayback={paused:true,position:60000,duration:180000,context:{uri:album},disallows:{},track_window:{current_track:{uri:track,name:'Scene <soundtrack>',artists:[{name:'Artist <one>'}],album:{uri:album}}}};
  musicStateTime=performance.now();musicResume=undefined;musicPending=undefined;musicMessage='';showMusicDock(true);syncMusicDock();
})()`;
module.exports = { musicFixture, setupPlayback, album, track };
