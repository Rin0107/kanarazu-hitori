---- MODULE Access ----
\* 誰のデータに届くか (src/worker/db.ts・session.ts) の仕様。
\* - 作品を出す・消すのは、生きているセッションの持ち主だけ (db.ts は WHERE user_id = ? で絞る)
\* - 作品 (と写真) を読めるのは、作者と、その作品が届いた人だけ (db.ts の next・workPhoto。持ち主の許可 2026-11-28)
\* - 自分の作品は自分に届かない。作品を消すと、その届け先も消える
\* - セッションは期限 (expires_at) の前だけ生きている (session.ts・db.ts の findLogin)
\* Access.cfg の INVARIANT ごとに、実装を検査するテスト "Spec_<名前>: …" がある (tests/unit/db.test.ts・worker.test.ts・plan/)。
EXTENDS Naturals

CONSTANTS Users, Items, MaxTime, None

VARIABLES owner, sessions, now, reads, last, delivered, deletes

vars == <<owner, sessions, now, reads, last, delivered, deletes>>

Init == /\ owner = [i \in Items |-> None]
        /\ sessions = {}
        /\ now = 0
        /\ reads = {}
        /\ last = None
        /\ delivered = {}
        /\ deletes = {}

\* u のセッションが今 生きている (期限の前)
Live(u) == \E s \in sessions : s[1] = u /\ now < s[2]

Tick == /\ now < MaxTime
        /\ now' = now + 1
        /\ UNCHANGED <<owner, sessions, reads, last, delivered, deletes>>

Login(u) == /\ now + 1 <= MaxTime
            /\ sessions' = sessions \cup {<<u, now + 1>>}
            /\ UNCHANGED <<owner, now, reads, last, delivered, deletes>>

Add(u, i) == /\ Live(u)
             /\ owner[i] = None
             /\ owner' = [owner EXCEPT ![i] = u]
             /\ last' = <<u, i, now>>
             /\ UNCHANGED <<sessions, now, reads, delivered, deletes>>

\* ほかの人の作品が u に届く (GET /api/gallery)。自分の作品は届かない
Deliver(u, i) == /\ Live(u)
                 /\ owner[i] # None
                 /\ owner[i] # u
                 /\ delivered' = delivered \cup {<<u, i>>}
                 /\ last' = <<u, i, now>>
                 /\ UNCHANGED <<owner, sessions, now, reads, deletes>>

\* 読めるのは、自分の作品か、自分に届いた作品だけ
Read(u, i) == /\ Live(u)
              /\ \/ owner[i] = u
                 \/ <<u, i>> \in delivered
              /\ reads' = reads \cup {<<u, i>>}
              /\ last' = <<u, i, now>>
              /\ UNCHANGED <<owner, sessions, now, delivered, deletes>>

\* 消せるのは持ち主だけ。消すと、読んだ記録と届け先も消える
Delete(u, i) == /\ Live(u)
                /\ owner[i] = u
                /\ owner' = [owner EXCEPT ![i] = None]
                /\ reads' = {r \in reads : r[2] # i}
                /\ delivered' = {d \in delivered : d[2] # i}
                /\ deletes' = deletes \cup {<<u, i, owner[i]>>}
                /\ last' = <<u, i, now>>
                /\ UNCHANGED <<sessions, now>>

\* 時間の終わり (行き詰まりではない)
Done == /\ now = MaxTime
        /\ UNCHANGED vars

Next == \/ Tick
        \/ Done
        \/ \E u \in Users : Login(u)
        \/ \E u \in Users, i \in Items : Add(u, i) \/ Deliver(u, i) \/ Read(u, i) \/ Delete(u, i)

Spec == Init /\ [][Next]_vars

\* 消したのは、全部 その時の持ち主
OwnerOnly == \A d \in deletes : d[1] = d[3]

\* 読んだものは、全部 読んだ人の作品か、読んだ人に届いた作品
DeliveredOnly == \A r \in reads : owner[r[2]] = r[1] \/ <<r[1], r[2]>> \in delivered

\* 最後に触れたのは、その時に生きていたセッションから
NoExpiredAccess == last = None \/ \E s \in sessions : s[1] = last[1] /\ last[3] < s[2]
====
