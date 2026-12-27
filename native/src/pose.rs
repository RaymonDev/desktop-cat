//! The numbers of a pose, in the same order as STAND in src/renderer/cat-data.js (checked at start-up).
#![allow(non_snake_case)]
macro_rules! pose { ($($k:ident)*) => {
    #[repr(C)] #[derive(Clone, Copy, Default, Debug)] pub struct Pose { $(pub $k: f64),* }
    pub const KEYS: &[&str] = &[$(stringify!($k)),*];
} }
pose!(hx hy hr mx my mr cx cy cr Hx Hy tilt yaw pitch sq fnx fny ffx ffy bnx bny bfx bfy legs haunch hindpaw ta tc tk tw tl tbx tby tfront flip tum tuck paws spread eye happy wide mouth tongue earL earR blush);
pub const N: usize = std::mem::size_of::<Pose>() / 8;
impl Pose {
    pub fn of(s: &[f64]) -> Pose { let mut p = Pose::default(); p.nums().copy_from_slice(&s[..N]); p }
    pub fn nums(&mut self) -> &mut [f64; N] { unsafe { &mut *(self as *mut Pose as *mut [f64; N]) } }
}
