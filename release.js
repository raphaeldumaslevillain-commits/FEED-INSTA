globalThis.releasedFeed = Object.freeze([
  {
    "id": "expertises",
    "src": "assets/posts/01-expertises.jpg",
    "alt": "Nos expertises — campagne d’influence, stratégie, événements, UGC, gifting, performance et affiliation",
    "pinned": true,
    "carousel": false,
    "slides": []
  },
  {
    "id": "upload-recap2026",
    "src": "feed/images/upload-recap2026.webp",
    "alt": "Récap 2026 — Anekdote",
    "pinned": false,
    "carousel": false,
    "slides": []
  },
  {
    "id": "upload-yvesrocher2026-1",
    "src": "feed/images/upload-yvesrocher2026-1.jpg",
    "alt": "Yves Rocher — L’Atelier des Vœux Enchantés",
    "caption": "Et si le plus beau vœu de Noël était celui que l’on se fait à soi-même ? ✨\n\nPour L’Atelier des Vœux Enchantés d’Yves Rocher, nous avons imaginé avec Chloé Morand une vidéo et un jeu-concours autour du temps pour soi.\n\nÀ la clé : deux abonnées invitées à partager la journée avec elle, entre ateliers et parenthèse de Noël.\n\nWhy it worked ? Parce que la communauté est entrée dans l’histoire.\n\nEt vous, quel vœu vous faites-vous pour 2027 ? 🧡\n\n#WhyItWorked #Anekdote #YvesRocher #MarketingInfluence #Noël2026",
    "pinned": false,
    "carousel": false,
    "slides": [
      {
        "src": "feed/images/upload-yvesrocher2026-2.jpg",
        "alt": "Faire vivre Noël au-delà de l’instant"
      },
      {
        "src": "feed/images/upload-yvesrocher2026-3.jpg",
        "alt": "Un vœu pour soi, un moment partagé"
      },
      {
        "src": "feed/images/upload-yvesrocher2026-4.jpg",
        "alt": "Des créateurs au cœur du récit"
      },
      {
        "src": "feed/images/upload-yvesrocher2026-5.jpg",
        "alt": "Une communauté dans l’histoire"
      },
      {
        "src": "feed/images/upload-yvesrocher2026-6.png",
        "alt": "We are impact makers"
      }
    ]
  },
  {
    "id": "upload-noel2026-0",
    "src": "feed/images/upload-noel2026-0-v7.jpg",
    "alt": "Récap Noël — L’équipe Anekdote",
    "caption": "Notre plus belle collab de l’année ? L’équipe. 🧡\n\nAu programme de cette fin d’année :\n/01 Un déjeuner fabuleux\n/02 Des pas de danse indienne (presque) synchronisés\n/03 Un micro que personne ne voulait rendre\n\nOn vous souhaite un Noël aussi joyeux, et aussi bien entouré que le notre🎄\n\nTaguez la personne qui ne lâche jamais le micro 🎤\n\n#Anekdote #RécapNoël #VieDAgence #TeamBuilding #Noël2026",
    "pinned": false,
    "carousel": false,
    "slides": [
      {
        "src": "feed/images/upload-noel2026-1.jpg",
        "alt": "Déjeuner d’équipe"
      },
      {
        "src": "feed/images/upload-noel2026-2.jpg",
        "alt": "Danse indienne"
      },
      {
        "src": "feed/images/upload-noel2026-3.png",
        "alt": "Karaoké"
      }
    ]
  },
  {
    "id": "peugeot",
    "src": "assets/posts/peugeot/01.jpg",
    "alt": "Anekdote accompagne Peugeot — Mondial de l’auto 2026",
    "carousel": true,
    "slides": [
      {
        "src": "assets/posts/peugeot/02.jpg",
        "alt": "Gabriel Rippe à la rencontre des Meilleurs Ouvriers de France"
      },
      {
        "src": "assets/posts/peugeot/03.jpg",
        "alt": "Célébration du partenariat Peugeot et Stade Toulousain"
      },
      {
        "src": "assets/posts/peugeot/04.jpg",
        "alt": "Immersion dans l’univers du WEC"
      },
      {
        "src": "assets/posts/peugeot/05.jpg",
        "alt": "Peugeot et Pathé avec l’équipe du Fantôme de l’Opéra"
      },
      {
        "src": "assets/posts/peugeot/06.jpg",
        "alt": "Célébration du partenariat Peugeot et Rossignol"
      }
    ]
  },
  {
    "id": "activations",
    "src": "assets/posts/02-activations.jpg",
    "alt": "Récap des plus belles activations de ce début d’année",
    "carousel": true,
    "slides": []
  },
  {
    "id": "mots-fleches",
    "src": "assets/posts/03-mots-fleches.jpg",
    "alt": "Les Mots Fléchés by Anekdote — parasols orange",
    "carousel": true,
    "slides": []
  },
  {
    "id": "emoji",
    "src": "assets/posts/04-emoji.jpg",
    "alt": "L’émoji qu’on a vs l’émoji qu’on mérite",
    "carousel": true,
    "slides": []
  },
  {
    "id": "glace",
    "src": "assets/posts/05-glace.jpg",
    "alt": "Glace orange Anekdote sous les palmiers",
    "carousel": false,
    "slides": []
  },
  {
    "id": "team",
    "src": "assets/posts/06-team.jpg",
    "alt": "Une membre de l’équipe Anekdote au travail",
    "carousel": true,
    "slides": []
  }
].map(post => {
  post.slides = Object.freeze(post.slides.map(Object.freeze));
  return Object.freeze(post);
}));
