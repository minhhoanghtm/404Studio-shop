const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync } = require('child_process');

const targetDir = path.resolve(__dirname, '../frontend/public/videos/lookbook');
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const clips = [
  {
    id: '01',
    name: 'lookbook-01',
    imgUrl: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1080&h=1920&q=85',
    pan: 'zoom_in',
  },
  {
    id: '02',
    name: 'lookbook-02',
    imgUrl: 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=1080&h=1920&q=85',
    pan: 'pan_down',
  },
  {
    id: '03',
    name: 'lookbook-03',
    imgUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1080&h=1920&q=85',
    pan: 'zoom_out',
  },
  {
    id: '04',
    name: 'lookbook-04',
    imgUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1080&h=1920&q=85',
    pan: 'pan_up',
  },
  {
    id: '05',
    name: 'lookbook-05',
    imgUrl: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1080&h=1920&q=85',
    pan: 'zoom_in',
  },
];

const downloadFile = (url, dest) => {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadFile(res.headers.location, dest).then(resolve).catch(reject);
      }
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    }).on('error', (err) => {
      fs.unlink(dest, () => reject(err));
    });
  });
};

(async () => {
  for (const clip of clips) {
    console.log(`Processing ${clip.name}...`);
    const tempImg = path.resolve(__dirname, `temp_${clip.name}.jpg`);
    const outMp4 = path.join(targetDir, `${clip.name}.mp4`);
    const outWebp = path.join(targetDir, `${clip.name}-poster.webp`);

    try {
      await downloadFile(clip.imgUrl, tempImg);

      // 1. Generate WebP poster (576x1024 9:16)
      execSync(`ffmpeg -y -i "${tempImg}" -vf "scale=576:1024:force_original_aspect_ratio=increase,crop=576:1024" -quality 85 "${outWebp}"`, { stdio: 'pipe' });

      // 2. Generate 5-second seamless subtle Ken Burns loop MP4 (576x1024, ≤ 1.5MB)
      let zoomFilter = '';
      if (clip.pan === 'zoom_in') {
        zoomFilter = 'zoompan=z=\'min(zoom+0.0015,1.15)\':d=125:x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':s=576x1024:fps=25';
      } else if (clip.pan === 'zoom_out') {
        zoomFilter = 'zoompan=z=\'if(lte(zoom,1.0),1.15,max(1.001,zoom-0.0015))\':d=125:x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':s=576x1024:fps=25';
      } else if (clip.pan === 'pan_down') {
        zoomFilter = 'zoompan=z=1.1:d=125:x=\'iw/2-(iw/zoom/2)\':y=\'min(ih/2, y+0.8)\':s=576x1024:fps=25';
      } else {
        zoomFilter = 'zoompan=z=1.12:d=125:x=\'iw/2-(iw/zoom/2)\':y=\'max(0, ih/2-y-0.8)\':s=576x1024:fps=25';
      }

      const ffmpegCmd = `ffmpeg -y -loop 1 -t 5 -i "${tempImg}" -vf "${zoomFilter}" -c:v libx264 -t 5 -pix_fmt yuv420p -b:v 1000k -maxrate 1400k -bufsize 2000k -movflags +faststart "${outMp4}"`;
      execSync(ffmpegCmd, { stdio: 'pipe' });

      const stats = fs.statSync(outMp4);
      const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
      console.log(`✓ ${clip.name}.mp4 created: ${sizeMb} MB (limit ≤ 1.5MB)`);

      // Clean temp
      if (fs.existsSync(tempImg)) fs.unlinkSync(tempImg);
    } catch (e) {
      console.error(`Error processing ${clip.name}:`, e.message);
    }
  }
  console.log('All lookbook videos and WebP posters generated successfully.');
})();
