# PlaceHolderName

Note these roles are not tentative

# Team Members

| Name               | GitHub                                          | Seneca Email           | Role            |
| ------------------ | ----------------------------------------------- | ---------------------- | --------------- |
| Ammar Alassal      | [ammaralassal](https://github.com/ammaralassal) | aalassal@myseneca.ca   | Backend         |
| Thai Zyong Nguyen  | [jooohneth](https://github.com/jooohneth)       | tznguyen@myseneca.ca   | Project Manager |
| Alikhan Ongdassyn  | [Skylixx0](https://github.com/Skylixx0)         | aongdassyn@myseneca.ca | Frontend        |
| Assylzhan Nurgazin | [zhanNurgazin](https://github.com/zhanNurgazin) | anurgazin1@myseneca.ca | Database        |

## Project Description

**Placeholder Name** is a curated platform designed to spotlight independent game developers by providing players with instant access to playable demos across mobile and desktop devices. Unlike Steam's massive catalog that can bury indie titles, we focus exclusively on showcasing emerging indie games through a streamlined, demo-first experience.

The platform empowers developers to build their audience before launch while giving players a low-commitment way to discover hidden gems. With features like developer profiles, community feedback tools, and cross-platform demo streaming, PlaceHolder bridges the gap between indie creators and their target audience, fostering a vibrant ecosystem where quality indie games gain the visibility they deserve without competing against AAA titles for attention.

**Key Differentiators:**

- Demo-focused discovery (play before you wishlist)
- Indie-exclusive curation to reduce noise
- Seamless cross-platform demo experience
- Direct developer-player engagement tools
- Lower platform fees to support independent creators

**Tech Stack**

- Frontend: React.js or Next.js (Web) or Flutter (Mobile) for the smooth vertical scroll UI.
- Backend: FastAPI
- Database: \* PostgreSQL: For user accounts, crowdfunding transactions, and game metadata.
- Neo4j (Optional/Advanced): A graph database to manage social connections and the recommendation engine. (NOT TENTATIVE)
- Video Infrastructure: AWS S3 for storage, coupled with AWS CloudFront (CDN) or Mux for optimized video delivery/transcoding.
- Payments: Stripe API for the crowdfunding/donation mechanism.

---

**Start Project**

Make sure you're in `backend`
- python3 -m venv venv
- source venv/bin/activate
- pip install -r requirements.txt (or whichever python package manager)
- uvicorn main:app --reload
