import { SQL } from 'bun';

// PG for just one call to get config
const configPg = new SQL(Bun.env.DATABASE_URL!)
const configDbCall = await configPg`SELECT * from config`.catch((err) => {
    throw new Error(`Error getting config:\n${err}`)
})


const config = Object.fromEntries(
    configDbCall.map((v: { key: string, value: string }) => [v.key, parseInt(v.value) || v.value])
)

await configPg.close()

const pg = new SQL({
    url: Bun.env.DATABASE_URL!,
    max: config.parallelism,
    onclose: client => {
        console.log('PostgreSQL connection closed');
    },
})



const result = await pg`SELECT price FROM products WHERE product_code = 'DEP 431-1902R'`.catch((err) => {
    console.error(err)
})
console.log(result)

