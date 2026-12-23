@flow:GUIDE-WALLET-BUY @role:guide @ui-verified
Feature: Buy guide credits
  As a guide I want to buy credits so that I can keep guiding students.

  Background:
    Given I am signed in as a guide and I open the "Wallet" tab of the guide console

  Scenario: Guide completes a mock top-up
    When I choose "Add credits"
    And I pick an amount in the "Mock top-up" form
    And I confirm the top-up
    Then my "Purchased credits" balance increases
    And the top-up appears in my wallet history marked as a mock payment

  Scenario: Guide cancels the top-up
    When I close the "Mock top-up" form without confirming
    Then my balance stays the same

  Scenario: Top-up fails
    Given the payment cannot be completed
    Then I see the failure message
    And my balance stays the same
