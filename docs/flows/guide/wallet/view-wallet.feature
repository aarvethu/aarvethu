@flow:GUIDE-WALLET-VIEW @role:guide @ui-verified
Feature: View wallet balance and ledger
  As a guide I want to see my credits and history so that I know what I have available.

  Background:
    Given I am signed in as a guide and I open the "Wallet" tab of the guide console

  Scenario: Guide sees wallet balances
    Then I see "Purchased credits" and "Guidance escrow" with my balances
    And I see the ledger of purchases, usage and grants

  Scenario: Guide opens the mock top-up
    When I choose "Add credits"
    Then I see the "Mock top-up" form with amount choices
    And I am told this is a demo top-up

  Scenario: Visitor who is not a guide
    Given I am signed out
    When I open the "Wallet" tab
    Then I am asked to sign in as a guide
