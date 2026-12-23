@flow:ADM-PARTNER-ORDER @role:admin @ui-verified
Feature: Reorder a landing partner
  As a Super Admin I want to change the order of partners in a rail so that the most important partners show first.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin moves a partner up
    When I choose "↑" on a partner that is not first
    Then the partner moves one place up in its rail
    And the new order is kept

  Scenario: Admin moves a partner down
    When I choose "↓" on a partner that is not last
    Then the partner moves one place down in its rail
    And the new order is kept

  Scenario: Edge partners
    Given a partner is first in its rail
    Then its "↑" button cannot be used
    And for the last partner, its "↓" button cannot be used
