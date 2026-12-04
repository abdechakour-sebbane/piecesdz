package com.piecesdz.app.ui.search

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.piecesdz.app.R
import com.piecesdz.app.data.Offer
import com.piecesdz.app.data.Wilaya
import com.piecesdz.app.data.localizedName
import java.text.NumberFormat
import java.util.Locale

@Composable
fun SearchScreen(
    onOpenStore: (Int) -> Unit,
    vm: SearchViewModel = viewModel(),
) {
    val params by vm.params.collectAsStateWithLifecycle()
    val results by vm.results.collectAsStateWithLifecycle()
    val wilayas by vm.wilayas.collectAsStateWithLifecycle()
    val lang = LocalConfiguration.current.locales[0].language

    Scaffold { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            Text(
                text = stringResource(R.string.app_name),
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 12.dp),
            )

            OutlinedTextField(
                value = params.query,
                onValueChange = vm::onQueryChange,
                placeholder = { Text(stringResource(R.string.search_hint)) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                trailingIcon = {
                    if (params.query.isNotEmpty()) {
                        IconButton(onClick = { vm.onQueryChange("") }) {
                            Icon(Icons.Default.Clear, contentDescription = stringResource(R.string.clear))
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            )

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 12.dp),
            ) {
                WilayaFilter(
                    wilayas = wilayas,
                    selectedCode = params.wilayaCode,
                    lang = lang,
                    onSelect = vm::onWilayaChange,
                )
                FilterChip(
                    selected = params.inStockOnly,
                    onClick = { vm.onInStockChange(!params.inStockOnly) },
                    label = { Text(stringResource(R.string.in_stock_only)) },
                )
                FilterChip(
                    selected = params.sort == SortMode.PRICE,
                    onClick = {
                        vm.onSortChange(
                            if (params.sort == SortMode.PRICE) SortMode.RELEVANCE else SortMode.PRICE,
                        )
                    },
                    label = { Text(stringResource(R.string.sort_price)) },
                )
            }

            when (val state = results) {
                ResultsState.Idle -> CenterMessage(hint = stringResource(R.string.idle_hint))
                ResultsState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                ResultsState.Empty -> CenterMessage(
                    title = stringResource(R.string.empty_title),
                    hint = stringResource(R.string.empty_hint),
                )
                ResultsState.Failed -> CenterMessage(
                    title = stringResource(R.string.error_title),
                    actionLabel = stringResource(R.string.retry),
                    onAction = vm::retry,
                )
                is ResultsState.Success -> LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    item {
                        Text(
                            text = stringResource(R.string.results_count, state.count),
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    items(state.offers, key = { it.offerId }) { offer ->
                        OfferCard(offer = offer, lang = lang, onClick = { onOpenStore(offer.store.id) })
                    }
                }
            }
        }
    }
}

@Composable
private fun WilayaFilter(
    wilayas: List<Wilaya>,
    selectedCode: Int?,
    lang: String,
    onSelect: (Int?) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val selected = wilayas.firstOrNull { it.code == selectedCode }

    Box {
        FilterChip(
            selected = selectedCode != null,
            onClick = { expanded = true },
            label = { Text(selected?.localizedName(lang) ?: stringResource(R.string.all_wilayas)) },
            trailingIcon = { Icon(Icons.Default.ArrowDropDown, contentDescription = null) },
        )
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(
                text = { Text(stringResource(R.string.all_wilayas)) },
                onClick = { onSelect(null); expanded = false },
            )
            wilayas.forEach { w ->
                DropdownMenuItem(
                    text = { Text("${w.code.toString().padStart(2, '0')} · ${w.localizedName(lang)}") },
                    onClick = { onSelect(w.code); expanded = false },
                )
            }
        }
    }
}

@Composable
private fun OfferCard(offer: Offer, lang: String, onClick: () -> Unit) {
    OutlinedCard(onClick = onClick, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.weight(1f).padding(end = 12.dp)) {
                    Text(
                        text = offer.part.localizedName(lang),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = listOf(offer.brand, conditionLabel(offer.condition))
                            .filter { it.isNotBlank() }
                            .joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Text(
                    text = formatPrice(offer.priceDzd),
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.primary,
                )
            }

            Spacer(Modifier.height(12.dp))

            Row(verticalAlignment = Alignment.Top) {
                Icon(
                    Icons.Default.LocationOn,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp).padding(top = 2.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Column(Modifier.padding(start = 6.dp)) {
                    Text(offer.store.name, style = MaterialTheme.typography.bodyMedium)
                    Text(
                        text = "${offer.store.city}, ${offer.store.wilaya.localizedName(lang)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Spacer(Modifier.height(8.dp))

            Text(
                text = if (offer.inStock) stringResource(R.string.in_stock, offer.stock)
                else stringResource(R.string.out_of_stock),
                style = MaterialTheme.typography.labelMedium,
                color = if (offer.inStock) MaterialTheme.colorScheme.primary
                else MaterialTheme.colorScheme.error,
            )
            if (offer.fits.isNotBlank()) {
                Text(
                    text = stringResource(R.string.fits, offer.fits),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun conditionLabel(condition: String): String = when (condition) {
    "used" -> stringResource(R.string.condition_used)
    "reconditioned" -> stringResource(R.string.condition_reconditioned)
    else -> stringResource(R.string.condition_new)
}

// "3 200 DA". Latin digits in every language, which is how prices are written in Algeria.
@Composable
private fun formatPrice(amountDzd: Int): String {
    val number = NumberFormat.getIntegerInstance(Locale.FRANCE).format(amountDzd)
    return stringResource(R.string.price_format, number)
}

@Composable
private fun CenterMessage(
    title: String? = null,
    hint: String? = null,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Column(
        modifier = Modifier.fillMaxSize().padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        if (title != null) {
            Text(title, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        }
        if (hint != null) {
            Text(
                text = hint,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = if (title != null) 8.dp else 0.dp),
            )
        }
        if (actionLabel != null && onAction != null) {
            Button(onClick = onAction, modifier = Modifier.padding(top = 16.dp)) { Text(actionLabel) }
        }
    }
}
